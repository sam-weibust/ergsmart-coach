-- Boathouse check-in.
--
-- A coach opens the check-in screen on a tablet at the boathouse. Athletes
-- either tap their name on it, or type the four-digit code it shows into
-- CrewSync on their own phone. The code changes every two minutes, so it only
-- works for someone standing in front of the screen.
--
-- Everything goes through the functions below; nobody reads the codes table
-- directly. Check-ins land in the same attendance table the app already uses,
-- so the no-show alert and weekly summaries pick them up.

-- "I'll be there" in the app already writes status = 'present', so that alone
-- means "said they're coming". arrived_at marks someone actually at the
-- boathouse; once a team uses the screen, the no-show alert goes by it.
ALTER TABLE public.attendance ADD COLUMN IF NOT EXISTS source text;
ALTER TABLE public.attendance ADD COLUMN IF NOT EXISTS arrived_at timestamptz;
COMMENT ON COLUMN public.attendance.source IS 'How the athlete arrived was recorded: boathouse_screen or boathouse_code. Null for app replies and older rows.';
COMMENT ON COLUMN public.attendance.arrived_at IS 'When the athlete checked in at the boathouse. Null means they only replied in the app.';

-- Athletes can still write their own attendance row ("I'll be there"), but
-- only the functions below may mark an arrival. Anything else that tries to
-- set arrived_at or source has the change quietly dropped.
CREATE OR REPLACE FUNCTION public.attendance_keep_arrival()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF coalesce(current_setting('crewsync.boathouse_write', true), '') = 'on' THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'INSERT' THEN
    NEW.arrived_at := NULL;
    NEW.source := NULL;
  ELSE
    NEW.arrived_at := OLD.arrived_at;
    NEW.source := OLD.source;
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS attendance_keep_arrival ON public.attendance;
CREATE TRIGGER attendance_keep_arrival
  BEFORE INSERT OR UPDATE ON public.attendance
  FOR EACH ROW EXECUTE FUNCTION public.attendance_keep_arrival();

CREATE TABLE IF NOT EXISTS public.team_checkin_codes (
  team_id uuid PRIMARY KEY REFERENCES public.teams(id) ON DELETE CASCADE,
  code text NOT NULL,
  previous_code text,
  rotated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.team_checkin_codes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.team_checkin_codes FROM anon, authenticated;

-- Wrong codes, so nobody can try all 10,000 from home.
CREATE TABLE IF NOT EXISTS public.team_checkin_failures (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id uuid NOT NULL,
  team_id uuid NOT NULL REFERENCES public.teams(id) ON DELETE CASCADE,
  at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS team_checkin_failures_user_at ON public.team_checkin_failures (user_id, at);
ALTER TABLE public.team_checkin_failures ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.team_checkin_failures FROM anon, authenticated;

-- Today's date where the team rows.
CREATE OR REPLACE FUNCTION public.team_local_date(_team_id uuid)
RETURNS date
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT (now() AT TIME ZONE coalesce(
    (SELECT t.time_zone FROM teams t
      WHERE t.id = _team_id AND EXISTS (SELECT 1 FROM pg_timezone_names z WHERE z.name = t.time_zone)),
    'America/New_York'))::date
$$;

-- The code the check-in screen shows. Coaches only. Makes a new code when the
-- current one is two minutes old; the one before stays good for a minute
-- after that, for someone mid-typing.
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
  IF auth.uid() IS NULL OR NOT is_team_coach(auth.uid(), _team_id) THEN
    RAISE EXCEPTION 'Only a coach of this team can open the check-in screen' USING ERRCODE = '42501';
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

-- An athlete types the code on their phone.
-- Returns checked_in, already, wrong_code, too_many_tries or not_on_team.
CREATE OR REPLACE FUNCTION public.check_in_with_code(_team_id uuid, _code text)
RETURNS text
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _me uuid := auth.uid();
  _row team_checkin_codes%ROWTYPE;
  _today date := team_local_date(_team_id);
  _clean text := regexp_replace(coalesce(_code, ''), '\D', '', 'g');
BEGIN
  IF _me IS NULL OR NOT is_team_member(_me, _team_id) THEN
    RETURN 'not_on_team';
  END IF;

  IF (SELECT count(*) FROM team_checkin_failures
       WHERE user_id = _me AND at > now() - interval '10 minutes') >= 5 THEN
    RETURN 'too_many_tries';
  END IF;

  SELECT * INTO _row FROM team_checkin_codes WHERE team_id = _team_id;
  -- coalesce: previous_code is often null, and a null here must mean "no match".
  IF NOT FOUND OR length(_clean) <> 4 OR NOT coalesce(
       (_clean = _row.code AND _row.rotated_at > now() - interval '3 minutes')
    OR (_clean = _row.previous_code AND _row.rotated_at > now() - interval '1 minute'),
    false
  ) THEN
    INSERT INTO team_checkin_failures (user_id, team_id) VALUES (_me, _team_id);
    DELETE FROM team_checkin_failures WHERE at < now() - interval '1 day';
    RETURN 'wrong_code';
  END IF;

  IF EXISTS (SELECT 1 FROM attendance WHERE user_id = _me AND team_id = _team_id AND date = _today
               AND arrived_at IS NOT NULL) THEN
    RETURN 'already';
  END IF;

  PERFORM set_config('crewsync.boathouse_write', 'on', true);
  INSERT INTO attendance (user_id, team_id, date, status, source, arrived_at)
  VALUES (_me, _team_id, _today, 'present', 'boathouse_code', now())
  ON CONFLICT (user_id, team_id, date)
    DO UPDATE SET status = 'present', source = 'boathouse_code', arrived_at = now();
  RETURN 'checked_in';
END;
$$;

-- A coach's check-in screen: an athlete taps their name.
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
  IF auth.uid() IS NULL OR NOT is_team_coach(auth.uid(), _team_id) THEN
    RAISE EXCEPTION 'Only a coach of this team can use the check-in screen' USING ERRCODE = '42501';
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

-- Undo a tap on the check-in screen (wrong name). Only touches a check-in
-- the screen made. If the screen created the row, it goes; if the athlete
-- had already replied "I'll be there", that reply stays and only the arrival
-- is cleared. A check-in by code from the athlete's own phone is left alone.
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
  IF auth.uid() IS NULL OR NOT is_team_coach(auth.uid(), _team_id) THEN
    RAISE EXCEPTION 'Only a coach of this team can use the check-in screen' USING ERRCODE = '42501';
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

REVOKE ALL ON FUNCTION public.team_local_date(uuid) FROM public, anon;
REVOKE ALL ON FUNCTION public.boathouse_code(uuid) FROM public, anon;
REVOKE ALL ON FUNCTION public.check_in_with_code(uuid, text) FROM public, anon;
REVOKE ALL ON FUNCTION public.boathouse_check_in(uuid, uuid) FROM public, anon;
REVOKE ALL ON FUNCTION public.boathouse_undo(uuid, uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.team_local_date(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.boathouse_code(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.check_in_with_code(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.boathouse_check_in(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.boathouse_undo(uuid, uuid) TO authenticated;
