-- Parent view.
--
-- A coach makes a one-time parent code for a parent contact and passes it on
-- themselves (nothing is sent from here). The parent signs in to CrewSync,
-- types the code, and their account is linked to that athlete.
-- parent_overview then returns, read-only, only what concerns their own
-- athlete: practices the athlete is in (boat, seat, time), team events open
-- to everyone, the athlete's race lineups and the regattas the athlete is
-- going to. No other athlete's name, no notes, no erg scores. Parents get no
-- write access to anything.
--
-- A code rather than matching the sign-in email: this project confirms
-- emails at sign-up without a link, so an email alone doesn't prove who
-- someone is.
--
-- Access ends on its own when the coach removes the parent contact (the link
-- is deleted with it) or the athlete leaves the team (the overview skips it).

CREATE TABLE IF NOT EXISTS public.parent_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  parent_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  contact_id uuid NOT NULL REFERENCES public.parent_contacts(id) ON DELETE CASCADE,
  athlete_id uuid NOT NULL,
  team_id uuid NOT NULL REFERENCES public.teams(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (parent_user_id, contact_id)
);
ALTER TABLE public.parent_links ENABLE ROW LEVEL SECURITY;
REVOKE INSERT, UPDATE, DELETE ON public.parent_links FROM anon, authenticated;
DROP POLICY IF EXISTS "Parents see their own links" ON public.parent_links;
CREATE POLICY "Parents see their own links" ON public.parent_links
  FOR SELECT TO authenticated USING (parent_user_id = auth.uid());
DROP POLICY IF EXISTS "Coaches see who has parent access" ON public.parent_links;
CREATE POLICY "Coaches see who has parent access" ON public.parent_links
  FOR SELECT TO authenticated USING (is_team_coach(auth.uid(), team_id));

CREATE TABLE IF NOT EXISTS public.parent_invites (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  contact_id uuid NOT NULL REFERENCES public.parent_contacts(id) ON DELETE CASCADE,
  code text NOT NULL UNIQUE,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT now() + interval '14 days',
  used_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  used_at timestamptz
);
ALTER TABLE public.parent_invites ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.parent_invites FROM anon, authenticated;

CREATE TABLE IF NOT EXISTS public.parent_invite_failures (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id uuid NOT NULL,
  at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS parent_invite_failures_user_at ON public.parent_invite_failures (user_id, at);
ALTER TABLE public.parent_invite_failures ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.parent_invite_failures FROM anon, authenticated;

-- A coach gets the parent code for one of their parent contacts: the one
-- still waiting to be used, or a new one. Returns {code, expires_at}.
CREATE OR REPLACE FUNCTION public.parent_invite_code(_contact_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  me uuid := auth.uid();
  c parent_contacts%ROWTYPE;
  inv parent_invites%ROWTYPE;
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  b bytea;
  new_code text;
BEGIN
  SELECT * INTO c FROM parent_contacts WHERE id = _contact_id;
  IF NOT FOUND OR me IS NULL OR NOT is_team_coach(me, c.team_id) THEN
    RAISE EXCEPTION 'Only the team''s coach can make a parent code' USING ERRCODE = '42501';
  END IF;
  SELECT * INTO inv FROM parent_invites
    WHERE contact_id = c.id AND used_at IS NULL AND expires_at > now() + interval '1 day'
    ORDER BY created_at DESC LIMIT 1;
  IF NOT FOUND THEN
    LOOP
      b := uuid_send(gen_random_uuid());
      SELECT string_agg(substr(alphabet, (get_byte(b, i) % 32) + 1, 1), '' ORDER BY i)
        INTO new_code FROM generate_series(0, 7) i;
      EXIT WHEN NOT EXISTS (SELECT 1 FROM parent_invites WHERE code = new_code);
    END LOOP;
    INSERT INTO parent_invites (contact_id, code, created_by) VALUES (c.id, new_code, me) RETURNING * INTO inv;
  END IF;
  RETURN jsonb_build_object('code', inv.code, 'expires_at', inv.expires_at);
END;
$$;

-- A signed-in parent types the code. Returns linked, wrong_code, expired,
-- used, own_athlete or too_many_tries.
CREATE OR REPLACE FUNCTION public.claim_parent_invite(_code text)
RETURNS text
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  me uuid := auth.uid();
  clean text := upper(regexp_replace(coalesce(_code, ''), '[^A-Za-z0-9]', '', 'g'));
  inv parent_invites%ROWTYPE;
  c parent_contacts%ROWTYPE;
BEGIN
  IF me IS NULL THEN RAISE EXCEPTION 'Sign in first' USING ERRCODE = '42501'; END IF;
  IF (SELECT count(*) FROM parent_invite_failures WHERE user_id = me AND at > now() - interval '15 minutes') >= 5 THEN
    RETURN 'too_many_tries';
  END IF;
  SELECT * INTO inv FROM parent_invites WHERE code = clean FOR UPDATE;
  IF NOT FOUND OR length(clean) <> 8 THEN
    INSERT INTO parent_invite_failures (user_id) VALUES (me);
    DELETE FROM parent_invite_failures WHERE at < now() - interval '1 day';
    RETURN 'wrong_code';
  END IF;
  SELECT * INTO c FROM parent_contacts WHERE id = inv.contact_id;
  IF inv.used_at IS NOT NULL THEN
    -- Typing it again is harmless; after leaving, a new code is needed.
    RETURN CASE WHEN EXISTS (SELECT 1 FROM parent_links WHERE parent_user_id = me AND contact_id = inv.contact_id)
      THEN 'linked' ELSE 'used' END;
  END IF;
  IF inv.expires_at <= now() THEN RETURN 'expired'; END IF;
  IF c.athlete_id = me THEN RETURN 'own_athlete'; END IF;
  IF NOT is_team_member(c.athlete_id, c.team_id) THEN RETURN 'expired'; END IF;

  INSERT INTO parent_links (parent_user_id, contact_id, athlete_id, team_id)
  VALUES (me, c.id, c.athlete_id, c.team_id)
  ON CONFLICT (parent_user_id, contact_id) DO NOTHING;
  UPDATE parent_invites SET used_by = me, used_at = now() WHERE id = inv.id;
  RETURN 'linked';
END;
$$;

-- A parent removes their own access.
CREATE OR REPLACE FUNCTION public.leave_parent_access(_link_id uuid)
RETURNS void
LANGUAGE sql
VOLATILE
SECURITY DEFINER
SET search_path = public
AS $$
  DELETE FROM parent_links WHERE id = _link_id AND parent_user_id = auth.uid();
$$;

-- Everything the parent view shows, for the signed-in parent only.
CREATE OR REPLACE FUNCTION public.parent_overview()
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT coalesce(jsonb_agg(x ORDER BY x->>'athlete_name'), '[]'::jsonb)
  FROM (
    SELECT jsonb_build_object(
      'link_id', l.id,
      'athlete_name', coalesce(nullif(btrim(p.full_name), ''), nullif(btrim(p.username), ''), 'Your athlete'),
      'team_name', t.name,
      'today', team_local_date(l.team_id),
      'practices', coalesce((
        SELECT jsonb_agg(jsonb_build_object(
          'date', b.practice_date, 'start_time', b.practice_start_time,
          'boat', b.name, 'boat_class', b.boat_class, 'seat', lineup_seat_of(b.seats, l.athlete_id))
          ORDER BY b.practice_date, b.practice_start_time NULLS LAST)
        FROM boat_lineups b
        WHERE b.team_id = l.team_id AND b.published_at IS NOT NULL
          AND b.practice_date BETWEEN team_local_date(l.team_id) AND team_local_date(l.team_id) + 21
          AND lineup_seat_of(b.seats, l.athlete_id) IS NOT NULL), '[]'::jsonb),
      'events', coalesce((
        SELECT jsonb_agg(jsonb_build_object(
          'title', e.title, 'type', e.event_type, 'date', e.date,
          'start_time', e.start_time, 'end_time', e.end_time, 'location', e.location)
          ORDER BY e.date, e.start_time NULLS LAST)
        FROM team_events e
        WHERE e.team_id = l.team_id
          AND coalesce(e.visible_to->>'type', 'all') = 'all'
          AND e.date BETWEEN team_local_date(l.team_id) AND team_local_date(l.team_id) + 60), '[]'::jsonb),
      'races', coalesce((
        SELECT jsonb_agg(jsonb_build_object(
          'name', r.race_name, 'date', r.race_date, 'boat_class', r.boat_class,
          'seat', lineup_seat_of(r.seats, l.athlete_id))
          ORDER BY r.race_date)
        FROM race_lineups r
        WHERE r.team_id = l.team_id AND r.race_date >= team_local_date(l.team_id)
          AND lineup_seat_of(r.seats, l.athlete_id) IS NOT NULL), '[]'::jsonb),
      'regattas', coalesce((
        SELECT jsonb_agg(jsonb_build_object(
          'name', g.name, 'date', g.event_date, 'end_date', g.end_date, 'location', g.location)
          ORDER BY g.event_date)
        FROM regatta_attendees a JOIN regattas g ON g.id = a.regatta_id
        WHERE a.user_id = l.athlete_id AND coalesce(g.end_date, g.event_date) >= team_local_date(l.team_id)), '[]'::jsonb)
    ) AS x
    FROM parent_links l
    JOIN teams t ON t.id = l.team_id
    LEFT JOIN profiles p ON p.id = l.athlete_id
    WHERE l.parent_user_id = auth.uid()
      AND is_team_member(l.athlete_id, l.team_id)
  ) s;
$$;

REVOKE ALL ON FUNCTION public.parent_invite_code(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.claim_parent_invite(text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.leave_parent_access(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.parent_overview() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.parent_invite_code(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.claim_parent_invite(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.leave_parent_access(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.parent_overview() TO authenticated;
