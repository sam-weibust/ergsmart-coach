-- Team captains.
--
-- A coach names a few athletes as captains. Captains can run the boathouse
-- check-in screen, mark teammates here or absent for today, pin posts on the
-- message board and ask the team a poll. They can't change lineups, workouts
-- or anything else a coach does.

CREATE TABLE IF NOT EXISTS public.team_captains (
  team_id uuid NOT NULL REFERENCES public.teams(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  added_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (team_id, user_id)
);
ALTER TABLE public.team_captains ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.team_captains FROM anon;

DROP POLICY IF EXISTS "Team can see its captains" ON public.team_captains;
CREATE POLICY "Team can see its captains" ON public.team_captains FOR SELECT TO authenticated
  USING (is_team_member(auth.uid(), team_id) OR is_team_coach(auth.uid(), team_id));
DROP POLICY IF EXISTS "Coaches name captains from the roster" ON public.team_captains;
CREATE POLICY "Coaches name captains from the roster" ON public.team_captains FOR INSERT TO authenticated
  WITH CHECK (is_team_coach(auth.uid(), team_id) AND is_team_member(user_id, team_id));
DROP POLICY IF EXISTS "Coaches remove captains" ON public.team_captains;
CREATE POLICY "Coaches remove captains" ON public.team_captains FOR DELETE TO authenticated
  USING (is_team_coach(auth.uid(), team_id));

-- A captain is still on the roster; leaving the team ends it.
CREATE OR REPLACE FUNCTION public.is_team_captain(_user_id uuid, _team_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (SELECT 1 FROM team_captains c WHERE c.team_id = _team_id AND c.user_id = _user_id)
     AND is_team_member(_user_id, _team_id)
$$;

-- Coaches and captains run the check-in screen.
CREATE OR REPLACE FUNCTION public.can_run_checkin(_user_id uuid, _team_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT _user_id IS NOT NULL AND (is_team_coach(_user_id, _team_id) OR is_team_captain(_user_id, _team_id))
$$;

-- The check-in screen functions from the boathouse check-in change, now
-- open to captains as well as coaches. Otherwise unchanged.
CREATE OR REPLACE FUNCTION public.boathouse_code(_team_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _row team_checkin_codes%ROWTYPE;
  _new text := lpad((floor(random() * 10000))::int::text, 4, '0');
BEGIN
  IF NOT can_run_checkin(auth.uid(), _team_id) THEN
    RAISE EXCEPTION 'Only a coach or captain of this team can open the check-in screen' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO _row FROM team_checkin_codes WHERE team_id = _team_id FOR UPDATE;
  IF NOT FOUND THEN
    INSERT INTO team_checkin_codes (team_id, code) VALUES (_team_id, _new) RETURNING * INTO _row;
  ELSIF _row.rotated_at <= now() - interval '2 minutes' THEN
    WHILE _new = _row.code LOOP
      _new := lpad((floor(random() * 10000))::int::text, 4, '0');
    END LOOP;
    UPDATE team_checkin_codes
       SET previous_code = CASE WHEN _row.rotated_at > now() - interval '3 minutes' THEN _row.code END,
           code = _new, rotated_at = now()
     WHERE team_id = _team_id
    RETURNING * INTO _row;
  END IF;

  RETURN jsonb_build_object(
    'code', _row.code,
    'expires_at', _row.rotated_at + interval '2 minutes',
    'date', team_local_date(_team_id));
END;
$$;

CREATE OR REPLACE FUNCTION public.boathouse_check_in(_team_id uuid, _user_id uuid)
RETURNS text
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _today date := team_local_date(_team_id);
BEGIN
  IF NOT can_run_checkin(auth.uid(), _team_id) THEN
    RAISE EXCEPTION 'Only a coach or captain of this team can use the check-in screen' USING ERRCODE = '42501';
  END IF;
  IF NOT is_team_member(_user_id, _team_id) THEN
    RETURN 'not_on_team';
  END IF;

  IF EXISTS (SELECT 1 FROM attendance WHERE user_id = _user_id AND team_id = _team_id AND date = _today
               AND arrived_at IS NOT NULL) THEN
    RETURN 'already';
  END IF;

  PERFORM set_config('crewsync.boathouse_write', 'on', true);
  INSERT INTO attendance (user_id, team_id, date, status, source, arrived_at)
  VALUES (_user_id, _team_id, _today, 'present', 'boathouse_screen', now())
  ON CONFLICT (user_id, team_id, date)
    DO UPDATE SET status = 'present', source = 'boathouse_screen', arrived_at = now();
  RETURN 'checked_in';
END;
$$;

CREATE OR REPLACE FUNCTION public.boathouse_undo(_team_id uuid, _user_id uuid)
RETURNS boolean
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _row attendance%ROWTYPE;
BEGIN
  IF NOT can_run_checkin(auth.uid(), _team_id) THEN
    RAISE EXCEPTION 'Only a coach or captain of this team can use the check-in screen' USING ERRCODE = '42501';
  END IF;
  SELECT * INTO _row FROM attendance
   WHERE user_id = _user_id AND team_id = _team_id AND date = team_local_date(_team_id)
     AND source = 'boathouse_screen' AND arrived_at IS NOT NULL;
  IF NOT FOUND THEN
    RETURN false;
  END IF;
  PERFORM set_config('crewsync.boathouse_write', 'on', true);
  IF _row.created_at >= _row.arrived_at - interval '1 second' THEN
    DELETE FROM attendance WHERE id = _row.id;
  ELSE
    UPDATE attendance SET arrived_at = NULL, source = NULL WHERE id = _row.id;
  END IF;
  RETURN true;
END;
$$;

-- A captain (or coach) marks a teammate here or absent for today. This is
-- the same as the coach's attendance list, not a boathouse arrival.
-- Returns marked or not_on_team.
CREATE OR REPLACE FUNCTION public.captain_mark_attendance(_team_id uuid, _user_id uuid, _status text)
RETURNS text
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _today date := team_local_date(_team_id);
BEGIN
  IF NOT can_run_checkin(auth.uid(), _team_id) THEN
    RAISE EXCEPTION 'Only a coach or captain of this team can take attendance' USING ERRCODE = '42501';
  END IF;
  IF _status NOT IN ('present', 'absent') THEN
    RAISE EXCEPTION 'Status must be present or absent' USING ERRCODE = '22023';
  END IF;
  IF NOT is_team_member(_user_id, _team_id) THEN
    RETURN 'not_on_team';
  END IF;
  INSERT INTO attendance (user_id, team_id, date, status, marked_by)
  VALUES (_user_id, _team_id, _today, _status, auth.uid())
  ON CONFLICT (user_id, team_id, date)
    DO UPDATE SET status = EXCLUDED.status, marked_by = auth.uid(), updated_at = now();
  RETURN 'marked';
END;
$$;

-- Pin or unpin a post. Coaches and captains can pin anyone's post; the
-- table itself only lets authors change their own posts.
CREATE OR REPLACE FUNCTION public.set_board_post_pinned(_post_id uuid, _pinned boolean)
RETURNS boolean
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _team uuid;
BEGIN
  SELECT team_id INTO _team FROM team_board_posts WHERE id = _post_id;
  IF _team IS NULL OR NOT can_run_checkin(auth.uid(), _team) THEN
    RAISE EXCEPTION 'Only a coach or captain of this team can pin posts' USING ERRCODE = '42501';
  END IF;
  UPDATE team_board_posts SET is_pinned = coalesce(_pinned, false) WHERE id = _post_id;
  RETURN coalesce(_pinned, false);
END;
$$;

REVOKE ALL ON FUNCTION public.is_team_captain(uuid, uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.can_run_checkin(uuid, uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.boathouse_code(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.boathouse_check_in(uuid, uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.boathouse_undo(uuid, uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.captain_mark_attendance(uuid, uuid, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.set_board_post_pinned(uuid, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_team_captain(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.can_run_checkin(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.boathouse_code(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.boathouse_check_in(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.boathouse_undo(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.captain_mark_attendance(uuid, uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.set_board_post_pinned(uuid, boolean) TO authenticated;
