-- Seat swap.
--
-- An athlete who can't make a practice gives up their seat in a published
-- lineup. The coach sees the open seat and puts a sub in with one tap. The
-- lineup itself still only changes through a coach: the athlete's request
-- is a row here, and the swap is done by fill_seat_swap, which checks that
-- the caller coaches the team and the sub is free.
-- No notifications are sent from here.

CREATE TABLE IF NOT EXISTS public.seat_swap_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  team_id uuid NOT NULL REFERENCES public.teams(id) ON DELETE CASCADE,
  lineup_id uuid NOT NULL REFERENCES public.boat_lineups(id) ON DELETE CASCADE,
  practice_date date NOT NULL,
  seat_number int NOT NULL,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  note text CHECK (char_length(note) <= 200),
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'filled', 'cancelled')),
  sub_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  resolved_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz
);
CREATE UNIQUE INDEX IF NOT EXISTS seat_swap_one_open
  ON public.seat_swap_requests (lineup_id, user_id) WHERE status = 'open';
CREATE INDEX IF NOT EXISTS seat_swap_team_date ON public.seat_swap_requests (team_id, practice_date);

ALTER TABLE public.seat_swap_requests ENABLE ROW LEVEL SECURITY;
-- Reads only. Every change goes through the functions below.
REVOKE INSERT, UPDATE, DELETE ON public.seat_swap_requests FROM anon, authenticated;
DROP POLICY IF EXISTS "Team sees seat swaps" ON public.seat_swap_requests;
CREATE POLICY "Team sees seat swaps" ON public.seat_swap_requests
  FOR SELECT TO authenticated
  USING (is_team_member(auth.uid(), team_id) OR is_team_coach(auth.uid(), team_id));

-- The seat a user holds in a lineup, or null.
CREATE OR REPLACE FUNCTION public.lineup_seat_of(_seats jsonb, _user_id uuid)
RETURNS int
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT (s->>'seat_number')::int
  FROM jsonb_array_elements(CASE WHEN jsonb_typeof(_seats) = 'array' THEN _seats ELSE '[]'::jsonb END) s
  WHERE s->>'user_id' = _user_id::text
  LIMIT 1
$$;

-- An athlete gives up their seat. Returns requested, already, not_in_lineup,
-- not_published or past.
CREATE OR REPLACE FUNCTION public.request_seat_swap(_lineup_id uuid, _note text DEFAULT NULL)
RETURNS text
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  me uuid := auth.uid();
  l boat_lineups%ROWTYPE;
  seat int;
BEGIN
  IF me IS NULL THEN RAISE EXCEPTION 'Sign in first' USING ERRCODE = '42501'; END IF;
  SELECT * INTO l FROM boat_lineups WHERE id = _lineup_id;
  IF NOT FOUND OR NOT is_team_member(me, l.team_id) THEN RETURN 'not_in_lineup'; END IF;
  IF l.published_at IS NULL THEN RETURN 'not_published'; END IF;
  IF l.practice_date IS NULL OR l.practice_date < team_local_date(l.team_id) THEN RETURN 'past'; END IF;
  seat := lineup_seat_of(l.seats, me);
  IF seat IS NULL THEN RETURN 'not_in_lineup'; END IF;
  IF EXISTS (SELECT 1 FROM seat_swap_requests WHERE lineup_id = _lineup_id AND user_id = me AND status = 'open') THEN
    RETURN 'already';
  END IF;
  INSERT INTO seat_swap_requests (team_id, lineup_id, practice_date, seat_number, user_id, note)
  VALUES (l.team_id, l.id, l.practice_date, seat, me, nullif(left(btrim(coalesce(_note, '')), 200), ''));
  RETURN 'requested';
END;
$$;

-- The athlete takes it back, or a coach dismisses it.
CREATE OR REPLACE FUNCTION public.cancel_seat_swap(_request_id uuid)
RETURNS text
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  me uuid := auth.uid();
  r seat_swap_requests%ROWTYPE;
BEGIN
  SELECT * INTO r FROM seat_swap_requests WHERE id = _request_id FOR UPDATE;
  IF NOT FOUND OR me IS NULL OR NOT (r.user_id = me OR is_team_coach(me, r.team_id)) THEN
    RAISE EXCEPTION 'Not allowed' USING ERRCODE = '42501';
  END IF;
  IF r.status <> 'open' THEN RETURN 'not_open'; END IF;
  UPDATE seat_swap_requests SET status = 'cancelled', resolved_by = me, resolved_at = now() WHERE id = r.id;
  RETURN 'cancelled';
END;
$$;

-- A coach puts a sub in the open seat. Returns filled, not_open,
-- seat_changed (the lineup was edited since), sub_not_on_team or
-- sub_busy (already in a boat that day).
CREATE OR REPLACE FUNCTION public.fill_seat_swap(_request_id uuid, _sub_user_id uuid)
RETURNS text
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  me uuid := auth.uid();
  r seat_swap_requests%ROWTYPE;
  l boat_lineups%ROWTYPE;
  sub_name text;
BEGIN
  SELECT * INTO r FROM seat_swap_requests WHERE id = _request_id FOR UPDATE;
  IF NOT FOUND OR me IS NULL OR NOT is_team_coach(me, r.team_id) THEN
    RAISE EXCEPTION 'Only a coach can fill a seat' USING ERRCODE = '42501';
  END IF;
  IF r.status <> 'open' THEN RETURN 'not_open'; END IF;
  IF NOT is_team_member(_sub_user_id, r.team_id) OR _sub_user_id = r.user_id THEN RETURN 'sub_not_on_team'; END IF;

  SELECT * INTO l FROM boat_lineups WHERE id = r.lineup_id FOR UPDATE;
  IF lineup_seat_of(l.seats, r.user_id) IS DISTINCT FROM r.seat_number THEN RETURN 'seat_changed'; END IF;
  IF EXISTS (
    SELECT 1 FROM boat_lineups o
    WHERE o.team_id = l.team_id AND o.practice_date = l.practice_date
      AND lineup_seat_of(o.seats, _sub_user_id) IS NOT NULL
  ) THEN RETURN 'sub_busy'; END IF;

  SELECT coalesce(nullif(btrim(p.full_name), ''), nullif(btrim(p.username), ''), 'Sub') INTO sub_name
    FROM profiles p WHERE p.id = _sub_user_id;

  UPDATE boat_lineups SET
    seats = (
      SELECT jsonb_agg(
        CASE WHEN s->>'user_id' = r.user_id::text
          THEN (s - 'rationale') || jsonb_build_object('user_id', _sub_user_id, 'name', coalesce(sub_name, 'Sub'))
          ELSE s END
        ORDER BY ord)
      FROM jsonb_array_elements(l.seats) WITH ORDINALITY AS e(s, ord)
    ),
    updated_at = now()
  WHERE id = l.id;

  UPDATE seat_swap_requests
    SET status = 'filled', sub_user_id = _sub_user_id, resolved_by = me, resolved_at = now()
    WHERE id = r.id;
  -- Anyone else who had given up a seat in the same boat keeps their request.
  RETURN 'filled';
END;
$$;

REVOKE ALL ON FUNCTION public.lineup_seat_of(jsonb, uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.request_seat_swap(uuid, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.cancel_seat_swap(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.fill_seat_swap(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.lineup_seat_of(jsonb, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.request_seat_swap(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.cancel_seat_swap(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.fill_seat_swap(uuid, uuid) TO authenticated;
