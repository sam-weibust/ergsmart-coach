-- Cox race plan.
--
-- For each saved race lineup, the coxswain (seat 0) or a coach writes the
-- race plan: the start, settling into base pace, the moves and calls, the
-- sprint, and anything else. The crew in that lineup sees it on their Today
-- screen on race day and the day before. Nobody else on the team sees it.

CREATE TABLE IF NOT EXISTS public.race_plans (
  race_lineup_id uuid PRIMARY KEY REFERENCES public.race_lineups(id) ON DELETE CASCADE,
  team_id uuid NOT NULL REFERENCES public.teams(id) ON DELETE CASCADE,
  start_plan text CHECK (char_length(start_plan) <= 1000),
  base_plan text CHECK (char_length(base_plan) <= 1000),
  moves text CHECK (char_length(moves) <= 2000),
  sprint_plan text CHECK (char_length(sprint_plan) <= 1000),
  notes text CHECK (char_length(notes) <= 1000),
  updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.race_plans ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.race_plans FROM anon;
-- Written only through save_race_plan.
REVOKE INSERT, UPDATE, DELETE ON public.race_plans FROM authenticated;

-- The seat someone has in a race lineup (0 is the cox), or null. Only for
-- someone still on that team.
CREATE OR REPLACE FUNCTION public.race_lineup_seat(_race_lineup_id uuid, _user_id uuid)
RETURNS int
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT lineup_seat_of(r.seats, _user_id) FROM race_lineups r
   WHERE r.id = _race_lineup_id AND is_team_member(_user_id, r.team_id)
$$;

-- Coaches, and the crew in the lineup, read the plan.
DROP POLICY IF EXISTS "Crew and coaches read the race plan" ON public.race_plans;
CREATE POLICY "Crew and coaches read the race plan" ON public.race_plans FOR SELECT TO authenticated
  USING (is_team_coach(auth.uid(), team_id) OR race_lineup_seat(race_lineup_id, auth.uid()) IS NOT NULL);

-- Save the plan. The cox of that lineup or a coach. Returns saved,
-- not_allowed or no_lineup.
CREATE OR REPLACE FUNCTION public.save_race_plan(
  _race_lineup_id uuid, _start text, _base text, _moves text, _sprint text, _notes text)
RETURNS text
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _r race_lineups%ROWTYPE;
  _clip text[] := ARRAY[
    left(nullif(btrim(coalesce(_start, '')), ''), 1000), left(nullif(btrim(coalesce(_base, '')), ''), 1000),
    left(nullif(btrim(coalesce(_moves, '')), ''), 2000), left(nullif(btrim(coalesce(_sprint, '')), ''), 1000),
    left(nullif(btrim(coalesce(_notes, '')), ''), 1000)];
BEGIN
  SELECT * INTO _r FROM race_lineups WHERE id = _race_lineup_id;
  IF NOT FOUND OR _r.team_id IS NULL THEN
    RETURN 'no_lineup';
  END IF;
  IF auth.uid() IS NULL OR NOT (
       is_team_coach(auth.uid(), _r.team_id)
       OR coalesce(race_lineup_seat(_race_lineup_id, auth.uid()) = 0, false)) THEN
    RETURN 'not_allowed';
  END IF;
  INSERT INTO race_plans (race_lineup_id, team_id, start_plan, base_plan, moves, sprint_plan, notes, updated_by)
  VALUES (_race_lineup_id, _r.team_id, _clip[1], _clip[2], _clip[3], _clip[4], _clip[5], auth.uid())
  ON CONFLICT (race_lineup_id) DO UPDATE SET
    start_plan = EXCLUDED.start_plan, base_plan = EXCLUDED.base_plan, moves = EXCLUDED.moves,
    sprint_plan = EXCLUDED.sprint_plan, notes = EXCLUDED.notes, updated_by = auth.uid(), updated_at = now();
  RETURN 'saved';
END;
$$;

REVOKE ALL ON FUNCTION public.race_lineup_seat(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.race_lineup_seat(uuid, uuid) TO authenticated;
REVOKE ALL ON FUNCTION public.save_race_plan(uuid, text, text, text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_race_plan(uuid, text, text, text, text, text) TO authenticated;
