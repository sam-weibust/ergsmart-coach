-- A small stand-in for the parts of the live CrewSync schema that the new
-- migrations touch, so they can run against a plain local Postgres.
-- Columns match the live project as of December 2026.
CREATE ROLE anon NOLOGIN;
CREATE ROLE authenticated NOLOGIN;
CREATE SCHEMA auth;
CREATE TABLE auth.users (id uuid PRIMARY KEY);
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS
  $$ SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
GRANT USAGE ON SCHEMA auth TO anon, authenticated;
GRANT EXECUTE ON FUNCTION auth.uid() TO anon, authenticated;

CREATE TABLE public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id),
  full_name text, username text, email text, role text, is_coxswain boolean DEFAULT false
);
CREATE TABLE public.teams (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text, coach_id uuid);
CREATE TABLE public.team_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), team_id uuid REFERENCES public.teams(id),
  user_id uuid REFERENCES auth.users(id), joined_at timestamptz DEFAULT now()
);
CREATE TABLE public.team_coaches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), team_id uuid REFERENCES public.teams(id),
  user_id uuid REFERENCES auth.users(id), role text DEFAULT 'assistant_coach'
);
CREATE TABLE public.friendships (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid, friend_id uuid, status text,
  created_at timestamptz DEFAULT now()
);
CREATE TABLE public.workout_shares (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), erg_workout_id uuid, strength_workout_id uuid,
  shared_by uuid, shared_with uuid, created_at timestamptz DEFAULT now()
);
CREATE TABLE public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid, type text, title text, body text,
  data jsonb, read boolean DEFAULT false, created_at timestamptz DEFAULT now()
);
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
-- The live policy that 20261213000001 replaces.
CREATE POLICY "Authenticated users can insert notifications" ON public.notifications
  FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "Users can view their own notifications" ON public.notifications
  FOR SELECT USING (auth.uid() = user_id);
CREATE TABLE public.attendance (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  team_id uuid NOT NULL REFERENCES public.teams(id) ON DELETE CASCADE,
  date date NOT NULL DEFAULT CURRENT_DATE,
  status text NOT NULL DEFAULT 'present' CHECK (status IN ('present', 'absent')),
  created_at timestamptz DEFAULT now(),
  UNIQUE (user_id, team_id, date)
);
ALTER TABLE public.attendance ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users manage own attendance" ON public.attendance
  FOR ALL USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
CREATE POLICY "Team members view attendance" ON public.attendance FOR SELECT USING (
  EXISTS (SELECT 1 FROM public.team_members WHERE team_id = attendance.team_id AND user_id = auth.uid())
  OR EXISTS (SELECT 1 FROM public.team_coaches WHERE team_id = attendance.team_id AND user_id = auth.uid()));
CREATE TABLE public.notification_preferences (user_id uuid PRIMARY KEY, lineup_published boolean DEFAULT true);

CREATE FUNCTION public.is_team_member(_user_id uuid, _team_id uuid) RETURNS boolean
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS
  $$ SELECT EXISTS (SELECT 1 FROM team_members WHERE user_id = _user_id AND team_id = _team_id) $$;
CREATE FUNCTION public.is_team_coach(_user_id uuid, _team_id uuid) RETURNS boolean
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS
  $$ SELECT EXISTS (SELECT 1 FROM teams WHERE id = _team_id AND coach_id = _user_id)
         OR EXISTS (SELECT 1 FROM team_coaches WHERE team_id = _team_id AND user_id = _user_id) $$;

CREATE TABLE public.boat_lineups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), team_id uuid REFERENCES public.teams(id), name text NOT NULL,
  boat_class text NOT NULL, status text, seats jsonb NOT NULL DEFAULT '[]', created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now(), created_by uuid, published_at timestamptz, practice_date date,
  practice_start_time time, season_id uuid, boat_id uuid, workout_plan text
);
ALTER TABLE public.boat_lineups ENABLE ROW LEVEL SECURITY;
CREATE POLICY boat_lineups_select_team ON public.boat_lineups FOR SELECT
  USING (is_team_member(auth.uid(), team_id) OR is_team_coach(auth.uid(), team_id));
CREATE POLICY boat_lineups_update_coach ON public.boat_lineups FOR UPDATE
  USING (is_team_coach(auth.uid(), team_id)) WITH CHECK (is_team_coach(auth.uid(), team_id));
CREATE POLICY boat_lineups_insert_coach ON public.boat_lineups FOR INSERT WITH CHECK (is_team_coach(auth.uid(), team_id));

GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO authenticated;
