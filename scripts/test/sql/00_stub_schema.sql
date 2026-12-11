-- A small stand-in for the parts of the live CrewSync schema that the new
-- migrations touch, so they can run against a plain local Postgres.
-- Columns match the live project as of December 2026.
CREATE ROLE anon NOLOGIN;
CREATE ROLE authenticated NOLOGIN;
CREATE SCHEMA auth;
CREATE TABLE auth.users (id uuid PRIMARY KEY, email text, email_confirmed_at timestamptz);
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
  marked_by uuid, created_at timestamptz DEFAULT now(), updated_at timestamptz DEFAULT now(),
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

CREATE TABLE public.parent_contacts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), team_id uuid NOT NULL REFERENCES public.teams(id),
  athlete_id uuid NOT NULL, parent_name text NOT NULL, parent_email text NOT NULL, relationship text,
  opted_in boolean DEFAULT true, created_at timestamptz DEFAULT now()
);
ALTER TABLE public.parent_contacts ENABLE ROW LEVEL SECURITY;
CREATE POLICY athlete_view_own_parent_contact ON public.parent_contacts FOR SELECT USING (athlete_id = auth.uid());
CREATE POLICY coach_manage_parent_contacts ON public.parent_contacts FOR ALL
  USING (EXISTS (SELECT 1 FROM public.teams WHERE teams.id = parent_contacts.team_id AND teams.coach_id = auth.uid()));
CREATE TABLE public.team_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), team_id uuid, coach_id uuid, title text, event_type text, date date,
  start_time time, end_time time, location text, description text, visible_to jsonb, is_recurring boolean,
  recurrence_rule text, notify_team boolean, created_at timestamptz DEFAULT now(), updated_at timestamptz DEFAULT now()
);
ALTER TABLE public.team_events ENABLE ROW LEVEL SECURITY;
CREATE TABLE public.race_lineups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), team_id uuid, race_name text, race_date date, boat_class text,
  seats jsonb, ai_rationale text, ai_factors jsonb, created_at timestamptz DEFAULT now(), created_by uuid
);
ALTER TABLE public.race_lineups ENABLE ROW LEVEL SECURITY;
CREATE TABLE public.regattas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text, event_date date, end_date date, location text
);
CREATE TABLE public.regatta_attendees (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid, regatta_id uuid REFERENCES public.regattas(id),
  created_at timestamptz DEFAULT now()
);
CREATE TABLE public.practice_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), team_id uuid NOT NULL, practice_date date NOT NULL,
  workout_description text, workout_published_at timestamptz, created_at timestamptz DEFAULT now()
);
ALTER TABLE public.practice_entries ENABLE ROW LEVEL SECURITY;
CREATE TABLE public.erg_assignments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), team_id uuid NOT NULL, coach_id uuid NOT NULL, title text NOT NULL,
  description text, pieces jsonb DEFAULT '[]', assigned_to jsonb DEFAULT '[]', scheduled_date date,
  status text DEFAULT 'active', created_at timestamptz DEFAULT now()
);
ALTER TABLE public.erg_assignments ENABLE ROW LEVEL SECURITY;
CREATE TABLE public.erg_assignment_results (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), assignment_id uuid NOT NULL, athlete_id uuid NOT NULL,
  status text DEFAULT 'pending', completed_at timestamptz, UNIQUE (assignment_id, athlete_id)
);
ALTER TABLE public.erg_assignment_results ENABLE ROW LEVEL SECURITY;
CREATE TABLE public.erg_scores (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), team_id uuid, user_id uuid, test_type text NOT NULL,
  time_seconds integer, recorded_at date NOT NULL DEFAULT CURRENT_DATE, source text DEFAULT 'manual',
  is_verified boolean NOT NULL DEFAULT false, created_at timestamptz DEFAULT now()
);
ALTER TABLE public.erg_scores ENABLE ROW LEVEL SECURITY;
CREATE POLICY erg_scores_insert_own_or_coach ON public.erg_scores FOR INSERT TO authenticated
  WITH CHECK ((user_id = auth.uid() OR is_team_coach(auth.uid(), team_id)) AND is_verified IS NOT TRUE);
CREATE POLICY erg_scores_select ON public.erg_scores FOR SELECT
  USING (user_id = auth.uid() OR is_team_member(auth.uid(), team_id) OR is_team_coach(auth.uid(), team_id));
CREATE TABLE public.team_board_posts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), team_id uuid, author_id uuid, parent_id uuid,
  category text DEFAULT 'general' CONSTRAINT team_board_posts_category_check
    CHECK (category = ANY (ARRAY['announcement', 'lineup', 'general'])),
  content text NOT NULL, is_pinned boolean DEFAULT false, is_edited boolean DEFAULT false,
  created_at timestamptz DEFAULT now(), updated_at timestamptz DEFAULT now()
);
ALTER TABLE public.team_board_posts ENABLE ROW LEVEL SECURITY;
CREATE POLICY team_board_posts_select_team ON public.team_board_posts FOR SELECT TO authenticated
  USING (is_team_member(auth.uid(), team_id) OR is_team_coach(auth.uid(), team_id));
CREATE POLICY team_board_posts_update_author ON public.team_board_posts FOR UPDATE TO authenticated
  USING (author_id = auth.uid()) WITH CHECK (author_id = auth.uid());

GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO authenticated;
-- Like Supabase: new functions and tables are granted to the API roles by
-- default, so a migration has to revoke from anon by name, not just PUBLIC.
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO anon;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO anon;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO anon, authenticated;
