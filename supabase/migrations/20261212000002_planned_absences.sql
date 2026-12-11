-- Planned absences (feature/coach-tools). Not applied by this PR.
--
-- Athletes add the days they'll miss; the team's coaches see them. Teammates
-- don't, since a reason can be personal.
CREATE TABLE IF NOT EXISTS public.planned_absences (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  team_id uuid NOT NULL REFERENCES public.teams(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  start_date date NOT NULL,
  end_date date NOT NULL,
  reason text CHECK (reason IN ('exam', 'college_visit', 'family', 'travel', 'other')),
  note text CHECK (char_length(note) <= 200),
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (end_date >= start_date),
  CHECK (end_date - start_date < 60)
);

CREATE INDEX IF NOT EXISTS planned_absences_team_dates
  ON public.planned_absences (team_id, start_date, end_date);

ALTER TABLE public.planned_absences ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Athletes see their own absences" ON public.planned_absences;
CREATE POLICY "Athletes see their own absences"
  ON public.planned_absences FOR SELECT TO authenticated
  USING (user_id = auth.uid());

DROP POLICY IF EXISTS "Coaches see their team's absences" ON public.planned_absences;
CREATE POLICY "Coaches see their team's absences"
  ON public.planned_absences FOR SELECT TO authenticated
  USING (public.is_team_coach(auth.uid(), team_id));

DROP POLICY IF EXISTS "Athletes add absences on their own teams" ON public.planned_absences;
CREATE POLICY "Athletes add absences on their own teams"
  ON public.planned_absences FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid() AND public.is_team_member(auth.uid(), team_id));

DROP POLICY IF EXISTS "Athletes change their own absences" ON public.planned_absences;
CREATE POLICY "Athletes change their own absences"
  ON public.planned_absences FOR UPDATE TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid() AND public.is_team_member(auth.uid(), team_id));

DROP POLICY IF EXISTS "Athletes and coaches remove absences" ON public.planned_absences;
CREATE POLICY "Athletes and coaches remove absences"
  ON public.planned_absences FOR DELETE TO authenticated
  USING (user_id = auth.uid() OR public.is_team_coach(auth.uid(), team_id));
