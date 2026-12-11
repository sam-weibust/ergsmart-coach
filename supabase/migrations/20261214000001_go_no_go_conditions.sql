-- Go or no-go conditions.
--
-- A coach sets where the boathouse is and the limits the team rows within.
-- The app reads the forecast for practice hours and shows go, caution or
-- no-go. The day's water temperature is logged by a coach at the dock.
-- Everyone on the team can see these; only coaches change them.

CREATE TABLE IF NOT EXISTS public.team_conditions (
  team_id uuid PRIMARY KEY REFERENCES public.teams(id) ON DELETE CASCADE,
  place_name text CHECK (char_length(place_name) <= 160),
  latitude double precision CHECK (latitude BETWEEN -90 AND 90),
  longitude double precision CHECK (longitude BETWEEN -180 AND 180),
  max_wind_mph numeric NOT NULL DEFAULT 15 CHECK (max_wind_mph > 0 AND max_wind_mph <= 60),
  max_gust_mph numeric NOT NULL DEFAULT 25 CHECK (max_gust_mph > 0 AND max_gust_mph <= 80),
  min_water_temp_f numeric CHECK (min_water_temp_f BETWEEN 32 AND 90),
  stop_for_lightning boolean NOT NULL DEFAULT true,
  practice_hours numeric NOT NULL DEFAULT 2 CHECK (practice_hours BETWEEN 0.5 AND 6),
  updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL DEFAULT auth.uid(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((latitude IS NULL) = (longitude IS NULL))
);
ALTER TABLE public.team_conditions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Team sees its conditions settings" ON public.team_conditions;
CREATE POLICY "Team sees its conditions settings" ON public.team_conditions
  FOR SELECT TO authenticated
  USING (is_team_member(auth.uid(), team_id) OR is_team_coach(auth.uid(), team_id));
DROP POLICY IF EXISTS "Coaches add conditions settings" ON public.team_conditions;
CREATE POLICY "Coaches add conditions settings" ON public.team_conditions
  FOR INSERT TO authenticated
  WITH CHECK (is_team_coach(auth.uid(), team_id));
DROP POLICY IF EXISTS "Coaches change conditions settings" ON public.team_conditions;
CREATE POLICY "Coaches change conditions settings" ON public.team_conditions
  FOR UPDATE TO authenticated
  USING (is_team_coach(auth.uid(), team_id))
  WITH CHECK (is_team_coach(auth.uid(), team_id));

CREATE TABLE IF NOT EXISTS public.team_water_temps (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  team_id uuid NOT NULL REFERENCES public.teams(id) ON DELETE CASCADE,
  date date NOT NULL,
  temp_f numeric NOT NULL CHECK (temp_f BETWEEN 28 AND 100),
  recorded_by uuid REFERENCES auth.users(id) ON DELETE SET NULL DEFAULT auth.uid(),
  recorded_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (team_id, date)
);
ALTER TABLE public.team_water_temps ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Team sees water temperatures" ON public.team_water_temps;
CREATE POLICY "Team sees water temperatures" ON public.team_water_temps
  FOR SELECT TO authenticated
  USING (is_team_member(auth.uid(), team_id) OR is_team_coach(auth.uid(), team_id));
DROP POLICY IF EXISTS "Coaches log water temperature" ON public.team_water_temps;
CREATE POLICY "Coaches log water temperature" ON public.team_water_temps
  FOR INSERT TO authenticated
  WITH CHECK (is_team_coach(auth.uid(), team_id) AND recorded_by = auth.uid());
DROP POLICY IF EXISTS "Coaches correct water temperature" ON public.team_water_temps;
CREATE POLICY "Coaches correct water temperature" ON public.team_water_temps
  FOR UPDATE TO authenticated
  USING (is_team_coach(auth.uid(), team_id))
  WITH CHECK (is_team_coach(auth.uid(), team_id) AND recorded_by = auth.uid());
