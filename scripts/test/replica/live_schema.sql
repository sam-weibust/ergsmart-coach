-- Copy of the live CrewSync definitions (Dec 11 2026) for every table and
-- helper function the December migrations touch: columns, defaults, checks,
-- keys, row-level security policies and grants, read from the live catalog.
-- Used by run-replica.sh to prove the migrations apply on the real schema.
CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE ROLE anon NOLOGIN;
CREATE ROLE authenticated NOLOGIN;
CREATE ROLE service_role NOLOGIN BYPASSRLS;
CREATE SCHEMA auth;
CREATE TABLE auth.users (id uuid PRIMARY KEY, email text, email_confirmed_at timestamptz);
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS
  $$ SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql STABLE AS
  $$ SELECT nullif(current_setting('request.jwt.claim.role', true), '') $$;
GRANT USAGE ON SCHEMA auth TO anon, authenticated, service_role;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA auth TO anon, authenticated, service_role;

create table public.profiles (id uuid not null, full_name text, email text, experience_level text, weight numeric, height numeric, goals text, created_at timestamp with time zone default now(), updated_at timestamp with time zone default now(), username text, user_type text default 'rower'::text, diet_goal text default 'maintain'::text, enable_strength_training boolean default true, enable_meal_plans boolean default true, allergies text[] default '{}'::text[], age integer, health_issues text[] default '{}'::text[], food_preferences text[] default '{}'::text[], graduation_year integer, side_preference text, position_preference text, weight_kg numeric(6,2), hydration_goal_ml integer default 2500, weight_unit text default 'lbs'::text, leaderboard_opt_in boolean default true not null, gender text, country text, healthkit_connected boolean default false, healthkit_last_synced timestamp with time zone, wants_launch_notification boolean default false not null, is_coxswain boolean default false, cox_weight_lbs numeric, cox_experience text, cox_steering_pref text, cox_voice_level integer, cox_years_coxing integer, cox_notes text, best_2k_seconds numeric, best_6k_seconds numeric, years_rowing integer, role text default 'athlete'::text, coach_city text, coach_state text, years_coaching integer, coaching_level text, contact_phone text, best_2k_date date, best_6k_date date, org_name text, org_title text, date_of_birth date, parental_consent_given boolean default false, last_active_at timestamp with time zone default now(), accepted_terms_at timestamp with time zone, terms_version text default '1.0'::text, disclaimer_acknowledged boolean default false, disclaimer_acknowledged_at timestamp with time zone, h2h_waiver_accepted boolean default false, h2h_waiver_accepted_at timestamp with time zone, message_transparency_acknowledged boolean default false, stripe_customer_id text, subscription_status text default 'free'::text, subscription_tier text default 'free'::text not null);
alter table public.profiles add constraint profiles_username_key UNIQUE (username);
alter table public.profiles add constraint profiles_pkey PRIMARY KEY (id);
alter table public.profiles add constraint profiles_gender_check CHECK ((gender = ANY (ARRAY['male'::text, 'female'::text, 'other'::text])));
alter table public.profiles add constraint profiles_diet_goal_check CHECK ((diet_goal = ANY (ARRAY['cut'::text, 'bulk'::text, 'maintain'::text])));
alter table public.profiles add constraint profiles_role_check CHECK (((role IS NULL) OR (role = ANY (ARRAY['athlete'::text, 'coxswain'::text, 'coach'::text, 'organizer'::text]))));
alter table public.profiles add constraint profiles_user_type_check CHECK ((user_type = ANY (ARRAY['rower'::text, 'coach'::text, 'coxswain'::text, 'organizer'::text])));
alter table public.profiles add constraint profiles_experience_level_check CHECK ((experience_level = ANY (ARRAY['beginner'::text, 'intermediate'::text, 'advanced'::text, 'elite'::text])));
alter table public.profiles add constraint profiles_id_fkey FOREIGN KEY (id) REFERENCES auth.users(id) ON DELETE CASCADE;

create table public.teams (id uuid default gen_random_uuid() not null, name text not null, description text, coach_id uuid not null, created_at timestamp with time zone default now(), join_code text default encode(gen_random_bytes(6), 'hex'::text), latitude double precision, longitude double precision, safesport_mode boolean default true not null, slug text, logo_url text, primary_color text default '#0a1628'::text, portal_public boolean default false, portal_description text, training_philosophy_id uuid);
alter table public.teams add constraint teams_join_code_key UNIQUE (join_code);
alter table public.teams add constraint teams_slug_unique UNIQUE (slug);
alter table public.teams add constraint teams_pkey PRIMARY KEY (id);
alter table public.teams add constraint teams_coach_id_fkey FOREIGN KEY (coach_id) REFERENCES profiles(id) ON DELETE CASCADE;

create table public.team_members (id uuid default gen_random_uuid() not null, team_id uuid not null, user_id uuid not null, joined_at timestamp with time zone default now());
alter table public.team_members add constraint team_members_team_id_user_id_key UNIQUE (team_id, user_id);
alter table public.team_members add constraint team_members_pkey PRIMARY KEY (id);
alter table public.team_members add constraint team_members_team_id_fkey FOREIGN KEY (team_id) REFERENCES teams(id) ON DELETE CASCADE;
alter table public.team_members add constraint team_members_user_id_fkey FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE;

create table public.team_coaches (id uuid default gen_random_uuid() not null, team_id uuid not null, user_id uuid not null, role text default 'assistant_coach'::text not null, invited_by uuid, joined_at timestamp with time zone default now(), created_at timestamp with time zone default now() not null);
alter table public.team_coaches add constraint team_coaches_team_id_user_id_key UNIQUE (team_id, user_id);
alter table public.team_coaches add constraint team_coaches_pkey PRIMARY KEY (id);
alter table public.team_coaches add constraint team_coaches_role_check CHECK ((role = ANY (ARRAY['head_coach'::text, 'assistant_coach'::text, 'volunteer_coach'::text])));
alter table public.team_coaches add constraint team_coaches_team_id_fkey FOREIGN KEY (team_id) REFERENCES teams(id) ON DELETE CASCADE;
alter table public.team_coaches add constraint team_coaches_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;

create table public.friendships (id uuid default gen_random_uuid() not null, user_id uuid not null, friend_id uuid not null, status text default 'pending'::text not null, created_at timestamp with time zone default now());
alter table public.friendships add constraint friendships_user_id_friend_id_key UNIQUE (user_id, friend_id);
alter table public.friendships add constraint friendships_pkey PRIMARY KEY (id);
alter table public.friendships add constraint friendships_check CHECK ((user_id <> friend_id));
alter table public.friendships add constraint friendships_friend_id_fkey FOREIGN KEY (friend_id) REFERENCES profiles(id) ON DELETE CASCADE;
alter table public.friendships add constraint friendships_user_id_fkey FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE;
create table public.team_athletic_directors (id uuid default gen_random_uuid() primary key, team_id uuid, user_id uuid, status text);

CREATE OR REPLACE FUNCTION public.get_user_ad_teams() RETURNS SETOF uuid LANGUAGE sql SECURITY DEFINER SET search_path TO 'public'
AS $function$ SELECT team_id FROM team_athletic_directors WHERE user_id = auth.uid() AND status = 'accepted' $function$;
CREATE OR REPLACE FUNCTION public.get_user_coached_team_ids() RETURNS SETOF uuid LANGUAGE sql SECURITY DEFINER SET search_path TO 'public'
AS $function$ SELECT team_id FROM team_coaches WHERE user_id = auth.uid() UNION SELECT id FROM teams WHERE coach_id = auth.uid() $function$;
CREATE OR REPLACE FUNCTION public.is_team_coach(_user_id uuid, _team_id uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$ SELECT EXISTS (SELECT 1 FROM public.teams WHERE id = _team_id AND coach_id = _user_id) OR EXISTS (SELECT 1 FROM public.team_coaches WHERE team_id = _team_id AND user_id = _user_id) $function$;
CREATE OR REPLACE FUNCTION public.is_team_head_coach(_user_id uuid, _team_id uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$ SELECT EXISTS (SELECT 1 FROM public.teams WHERE id = _team_id AND coach_id = _user_id) OR EXISTS (SELECT 1 FROM public.team_coaches WHERE team_id = _team_id AND user_id = _user_id AND role = 'head_coach') $function$;
CREATE OR REPLACE FUNCTION public.is_team_member(_user_id uuid, _team_id uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$ SELECT EXISTS (SELECT 1 FROM public.team_members WHERE user_id = _user_id AND team_id = _team_id) $function$;
CREATE OR REPLACE FUNCTION public.search_users_for_friend_request(search_term text, current_user_id uuid) RETURNS TABLE(id uuid, username text, email text) LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$ BEGIN RETURN QUERY SELECT p.id, p.username, p.email FROM profiles p WHERE p.id != current_user_id AND (LOWER(p.email) = LOWER(search_term) OR LOWER(p.username) = LOWER(search_term)) LIMIT 1; END; $function$;

alter table public.profiles enable row level security;
create policy "Coaches can view team member profiles" on public.profiles as PERMISSIVE for SELECT to authenticated using ((EXISTS ( SELECT 1 FROM (team_members tm JOIN teams t ON ((t.id = tm.team_id))) WHERE ((tm.user_id = profiles.id) AND (t.coach_id = auth.uid())))));
create policy "Team members can view teammate profiles" on public.profiles as PERMISSIVE for SELECT to authenticated using ((EXISTS ( SELECT 1 FROM (team_members my_membership JOIN team_members their_membership ON ((my_membership.team_id = their_membership.team_id))) WHERE ((my_membership.user_id = auth.uid()) AND (their_membership.user_id = profiles.id)))));
create policy "Users can insert their own profile" on public.profiles as PERMISSIVE for INSERT to public with check ((auth.uid() = id));
create policy "Users can update their own profile" on public.profiles as PERMISSIVE for UPDATE to public using ((id = auth.uid())) with check ((id = auth.uid()));
create policy "Users can view friend profiles" on public.profiles as PERMISSIVE for SELECT to authenticated using ((EXISTS ( SELECT 1 FROM friendships WHERE ((friendships.status = 'accepted'::text) AND (((friendships.user_id = auth.uid()) AND (friendships.friend_id = profiles.id)) OR ((friendships.friend_id = auth.uid()) AND (friendships.user_id = profiles.id)))))));
create policy "Users can view own profile" on public.profiles as PERMISSIVE for SELECT to authenticated using ((auth.uid() = id));
create policy "Users can view pending requester profiles" on public.profiles as PERMISSIVE for SELECT to public using ((EXISTS ( SELECT 1 FROM friendships WHERE ((friendships.user_id = profiles.id) AND (friendships.friend_id = auth.uid()) AND (friendships.status = 'pending'::text)))));

alter table public.teams enable row level security;
create policy "Coaches can create teams" on public.teams as PERMISSIVE for INSERT to public with check ((auth.uid() = coach_id));
create policy "Coaches can delete their teams" on public.teams as PERMISSIVE for DELETE to public using ((auth.uid() = coach_id));
create policy "Coaches can update their teams" on public.teams as PERMISSIVE for UPDATE to public using ((auth.uid() = coach_id));
create policy "Users can view their teams" on public.teams as PERMISSIVE for SELECT to public using (((auth.uid() = coach_id) OR is_team_member(auth.uid(), id)));
create policy tad_team_select on public.teams as PERMISSIVE for SELECT to public using ((id IN ( SELECT get_user_ad_teams() AS get_user_ad_teams)));

alter table public.team_members enable row level security;
create policy "Coaches can add members" on public.team_members as PERMISSIVE for INSERT to public with check (is_team_coach(auth.uid(), team_id));
create policy "Coaches can remove members" on public.team_members as PERMISSIVE for DELETE to public using (is_team_coach(auth.uid(), team_id));
create policy "Users can view team memberships" on public.team_members as PERMISSIVE for SELECT to public using (((user_id = auth.uid()) OR is_team_coach(auth.uid(), team_id)));
create policy tad_team_members_select on public.team_members as PERMISSIVE for SELECT to public using ((team_id IN ( SELECT get_user_ad_teams() AS get_user_ad_teams)));

alter table public.team_coaches enable row level security;
create policy team_coaches_delete on public.team_coaches as PERMISSIVE for DELETE to public using (is_team_head_coach(auth.uid(), team_id));
create policy team_coaches_insert on public.team_coaches as PERMISSIVE for INSERT to public with check (is_team_head_coach(auth.uid(), team_id));
create policy team_coaches_select on public.team_coaches as PERMISSIVE for SELECT to public using (((auth.uid() = user_id) OR (team_id IN ( SELECT teams.id FROM teams WHERE (teams.coach_id = auth.uid()))) OR (team_id IN ( SELECT team_members.team_id FROM team_members WHERE (team_members.user_id = auth.uid()))) OR (team_id IN ( SELECT get_user_coached_team_ids() AS get_user_coached_team_ids))));
create policy team_coaches_update on public.team_coaches as PERMISSIVE for UPDATE to public using (is_team_head_coach(auth.uid(), team_id)) with check (is_team_head_coach(auth.uid(), team_id));

alter table public.friendships enable row level security;
create policy "Users can accept/reject friendship requests" on public.friendships as PERMISSIVE for UPDATE to public using ((auth.uid() = friend_id));
create policy "Users can create friendship requests" on public.friendships as PERMISSIVE for INSERT to public with check ((auth.uid() = user_id));
create policy "Users can delete their own friendships" on public.friendships as PERMISSIVE for DELETE to public using (((auth.uid() = user_id) OR (auth.uid() = friend_id)));
create policy "Users can view their own friendships" on public.friendships as PERMISSIVE for SELECT to public using (((auth.uid() = user_id) OR (auth.uid() = friend_id)));

create table public.workout_shares (id uuid default gen_random_uuid() not null, erg_workout_id uuid, strength_workout_id uuid, shared_by uuid not null, shared_with uuid not null, created_at timestamp with time zone default now());
alter table public.workout_shares add constraint workout_shares_pkey PRIMARY KEY (id);
alter table public.workout_shares add constraint workout_shares_check CHECK ((((erg_workout_id IS NOT NULL) AND (strength_workout_id IS NULL)) OR ((erg_workout_id IS NULL) AND (strength_workout_id IS NOT NULL))));
alter table public.workout_shares add constraint workout_shares_shared_by_fkey FOREIGN KEY (shared_by) REFERENCES profiles(id) ON DELETE CASCADE;
alter table public.workout_shares add constraint workout_shares_shared_with_fkey FOREIGN KEY (shared_with) REFERENCES profiles(id) ON DELETE CASCADE;
alter table public.workout_shares enable row level security;
create policy "Users can create shares for their workouts" on public.workout_shares as PERMISSIVE for INSERT to public with check ((auth.uid() = shared_by));
create policy "Users can delete their own shares" on public.workout_shares as PERMISSIVE for DELETE to public using ((auth.uid() = shared_by));
create policy "Users can view shares involving them" on public.workout_shares as PERMISSIVE for SELECT to public using (((auth.uid() = shared_by) OR (auth.uid() = shared_with)));

create table public.notifications (id uuid default gen_random_uuid() not null, user_id uuid not null, type text not null, title text not null, body text not null, data jsonb, read boolean default false not null, created_at timestamp with time zone default now() not null);
alter table public.notifications add constraint notifications_pkey PRIMARY KEY (id);
alter table public.notifications add constraint notifications_user_id_fkey FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE;
alter table public.notifications enable row level security;
create policy "Authenticated users can insert notifications" on public.notifications as PERMISSIVE for INSERT to authenticated with check (((auth.uid() = user_id) OR (EXISTS ( SELECT 1 FROM friendships WHERE ((friendships.status = 'accepted'::text) AND (((friendships.user_id = auth.uid()) AND (friendships.friend_id = notifications.user_id)) OR ((friendships.friend_id = auth.uid()) AND (friendships.user_id = notifications.user_id)))))) OR (EXISTS ( SELECT 1 FROM friendships WHERE ((friendships.status = 'pending'::text) AND (friendships.user_id = auth.uid()) AND (friendships.friend_id = notifications.user_id))))));
create policy "Users can delete their own notifications" on public.notifications as PERMISSIVE for DELETE to public using ((auth.uid() = user_id));
create policy "Users can update their own notifications" on public.notifications as PERMISSIVE for UPDATE to public using ((auth.uid() = user_id));
create policy "Users can view their own notifications" on public.notifications as PERMISSIVE for SELECT to public using ((auth.uid() = user_id));

create table public.notification_preferences (id uuid default gen_random_uuid() not null, user_id uuid not null, friend_request boolean default true, friend_accepted boolean default true, team_board_post boolean default true, coach_viewed_profile boolean default true, new_pr boolean default true, weekly_challenge boolean default true, training_plan_updated boolean default true, lineup_published boolean default true, practice_reminder boolean default true, direct_message boolean default true, whoop_low_recovery boolean default true, personal_best boolean default true, unsubscribe_token text default (gen_random_uuid())::text not null, created_at timestamp with time zone default now(), updated_at timestamp with time zone default now(), training_reminders boolean default true, workout_published boolean default true not null);
alter table public.notification_preferences add constraint notification_preferences_user_id_key UNIQUE (user_id);
alter table public.notification_preferences add constraint notification_preferences_pkey PRIMARY KEY (id);
alter table public.notification_preferences add constraint notification_preferences_user_id_fkey FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE;
alter table public.notification_preferences enable row level security;
create policy np_insert_own on public.notification_preferences as PERMISSIVE for INSERT to public with check ((auth.uid() = user_id));
create policy np_select_own on public.notification_preferences as PERMISSIVE for SELECT to public using ((auth.uid() = user_id));
create policy np_update_own on public.notification_preferences as PERMISSIVE for UPDATE to public using ((auth.uid() = user_id));

create table public.attendance (id uuid default gen_random_uuid() not null, team_id uuid not null, user_id uuid not null, date date default CURRENT_DATE not null, status text default 'present'::text not null, notes text, marked_by uuid, created_at timestamp with time zone default now(), updated_at timestamp with time zone default now());
alter table public.attendance add constraint attendance_team_id_user_id_date_key UNIQUE (team_id, user_id, date);
alter table public.attendance add constraint attendance_pkey PRIMARY KEY (id);
alter table public.attendance add constraint attendance_status_check CHECK ((status = ANY (ARRAY['present'::text, 'absent'::text, 'late'::text, 'excused'::text])));
alter table public.attendance add constraint attendance_marked_by_fkey FOREIGN KEY (marked_by) REFERENCES auth.users(id);
alter table public.attendance add constraint attendance_team_id_fkey FOREIGN KEY (team_id) REFERENCES teams(id) ON DELETE CASCADE;
alter table public.attendance add constraint attendance_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public.attendance enable row level security;
create policy "Athletes insert own attendance" on public.attendance as PERMISSIVE for INSERT to public with check ((user_id = auth.uid()));
create policy "Athletes update own attendance" on public.attendance as PERMISSIVE for UPDATE to public using ((user_id = auth.uid())) with check ((user_id = auth.uid()));
create policy "Team members view attendance" on public.attendance as PERMISSIVE for SELECT to public using (((user_id = auth.uid()) OR (EXISTS ( SELECT 1 FROM team_members WHERE ((team_members.team_id = attendance.team_id) AND (team_members.user_id = auth.uid())))) OR (EXISTS ( SELECT 1 FROM team_coaches WHERE ((team_coaches.team_id = attendance.team_id) AND (team_coaches.user_id = auth.uid())))) OR (EXISTS ( SELECT 1 FROM teams WHERE ((teams.id = attendance.team_id) AND (teams.coach_id = auth.uid()))))));
create policy attendance_insert_coach on public.attendance as PERMISSIVE for INSERT to public with check (is_team_coach(auth.uid(), team_id));
create policy attendance_update_coach on public.attendance as PERMISSIVE for UPDATE to public using (is_team_coach(auth.uid(), team_id)) with check (is_team_coach(auth.uid(), team_id));

create table public.team_boats (id uuid default gen_random_uuid() not null, team_id uuid not null, name text not null, boat_class text not null, is_active boolean default true, created_at timestamp with time zone default now());
alter table public.team_boats add constraint team_boats_pkey PRIMARY KEY (id);
alter table public.team_boats add constraint team_boats_team_id_fkey FOREIGN KEY (team_id) REFERENCES teams(id) ON DELETE CASCADE;

create table public.boat_lineups (id uuid default gen_random_uuid() not null, team_id uuid, name text not null, boat_class text not null, status text default 'draft'::text, seats jsonb default '[]'::jsonb not null, ai_suggestion_used boolean default false, ai_rationale text, created_at timestamp with time zone default now(), updated_at timestamp with time zone default now(), created_by uuid, published_at timestamp with time zone, practice_date date, practice_start_time time without time zone, season_id uuid, boat_id uuid, workout_plan text);
alter table public.boat_lineups add constraint boat_lineups_pkey PRIMARY KEY (id);
alter table public.boat_lineups add constraint boat_lineups_boat_id_fkey FOREIGN KEY (boat_id) REFERENCES team_boats(id);
alter table public.boat_lineups add constraint boat_lineups_created_by_fkey FOREIGN KEY (created_by) REFERENCES profiles(id);
alter table public.boat_lineups add constraint boat_lineups_team_id_fkey FOREIGN KEY (team_id) REFERENCES teams(id) ON DELETE CASCADE;
alter table public.boat_lineups enable row level security;
create policy boat_lineups_delete_coach on public.boat_lineups as PERMISSIVE for DELETE to public using (is_team_coach(auth.uid(), team_id));
create policy boat_lineups_insert_coach on public.boat_lineups as PERMISSIVE for INSERT to public with check (is_team_coach(auth.uid(), team_id));
create policy boat_lineups_select_team on public.boat_lineups as PERMISSIVE for SELECT to public using ((is_team_member(auth.uid(), team_id) OR is_team_coach(auth.uid(), team_id)));
create policy boat_lineups_update_coach on public.boat_lineups as PERMISSIVE for UPDATE to public using (is_team_coach(auth.uid(), team_id)) with check (is_team_coach(auth.uid(), team_id));

create table public.practice_attendance (id uuid default gen_random_uuid() not null, lineup_id uuid not null, user_id uuid not null, status text default 'no_response'::text not null, responded_at timestamp with time zone, overridden_by uuid, created_at timestamp with time zone default now());
alter table public.practice_attendance add constraint practice_attendance_lineup_id_user_id_key UNIQUE (lineup_id, user_id);
alter table public.practice_attendance add constraint practice_attendance_pkey PRIMARY KEY (id);
alter table public.practice_attendance add constraint practice_attendance_status_check CHECK ((status = ANY (ARRAY['yes'::text, 'no'::text, 'maybe'::text, 'no_response'::text])));
alter table public.practice_attendance add constraint practice_attendance_lineup_id_fkey FOREIGN KEY (lineup_id) REFERENCES boat_lineups(id) ON DELETE CASCADE;
alter table public.practice_attendance add constraint practice_attendance_user_id_fkey FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE;
alter table public.practice_attendance enable row level security;
create policy "Attendance visible to team" on public.practice_attendance as PERMISSIVE for SELECT to public using (((user_id = auth.uid()) OR (EXISTS ( SELECT 1 FROM ((boat_lineups bl JOIN teams t ON ((t.id = bl.team_id))) LEFT JOIN team_members tm ON (((tm.team_id = t.id) AND (tm.user_id = auth.uid())))) WHERE ((bl.id = practice_attendance.lineup_id) AND ((t.coach_id = auth.uid()) OR (tm.user_id IS NOT NULL)))))));
create policy "Athletes update own attendance" on public.practice_attendance as PERMISSIVE for UPDATE to public using (((user_id = auth.uid()) OR (EXISTS ( SELECT 1 FROM (boat_lineups bl JOIN teams t ON ((t.id = bl.team_id))) WHERE ((bl.id = practice_attendance.lineup_id) AND (t.coach_id = auth.uid()))))));

create table public.race_lineups (id uuid default gen_random_uuid() not null, team_id uuid, race_name text, race_date date, boat_class text not null, seats jsonb default '[]'::jsonb not null, ai_rationale text, ai_factors jsonb, created_at timestamp with time zone default now(), created_by uuid);
alter table public.race_lineups add constraint race_lineups_pkey PRIMARY KEY (id);
alter table public.race_lineups add constraint race_lineups_team_id_fkey FOREIGN KEY (team_id) REFERENCES teams(id) ON DELETE CASCADE;
alter table public.race_lineups enable row level security;
create policy race_lineups_select_team on public.race_lineups as PERMISSIVE for SELECT to public using ((is_team_member(auth.uid(), team_id) OR is_team_coach(auth.uid(), team_id)));
create policy race_lineups_insert_coach on public.race_lineups as PERMISSIVE for INSERT to public with check (is_team_coach(auth.uid(), team_id));

create table public.regattas (id uuid default gen_random_uuid() not null, external_id text, name text not null, event_date date, end_date date, location text, state text, host_club text, event_type text, rc_url text, events jsonb default '[]'::jsonb, cached_at timestamp with time zone default now(), created_at timestamp with time zone default now(), updated_at timestamp with time zone default now(), crewtimer_id text, level text, status text default 'upcoming'::text, raw_data jsonb, fetched_at timestamp with time zone);
alter table public.regattas add constraint regattas_external_id_key UNIQUE (external_id);
alter table public.regattas add constraint regattas_pkey PRIMARY KEY (id);
alter table public.regattas enable row level security;
create policy "Anyone can view regattas" on public.regattas as PERMISSIVE for SELECT to public using (true);

create table public.regatta_attendees (id uuid default gen_random_uuid() not null, user_id uuid not null, regatta_id uuid not null, created_at timestamp with time zone default now());
alter table public.regatta_attendees add constraint regatta_attendees_user_id_regatta_id_key UNIQUE (user_id, regatta_id);
alter table public.regatta_attendees add constraint regatta_attendees_pkey PRIMARY KEY (id);
alter table public.regatta_attendees add constraint regatta_attendees_regatta_id_fkey FOREIGN KEY (regatta_id) REFERENCES regattas(id) ON DELETE CASCADE;
alter table public.regatta_attendees add constraint regatta_attendees_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public.regatta_attendees enable row level security;
create policy "Anyone can view attendees" on public.regatta_attendees as PERMISSIVE for SELECT to public using (true);
create policy "Users can manage own attendance" on public.regatta_attendees as PERMISSIVE for ALL to public using ((auth.uid() = user_id)) with check ((auth.uid() = user_id));

create table public.team_events (id uuid default gen_random_uuid() not null, team_id uuid not null, coach_id uuid not null, title text not null, event_type text default 'other'::text not null, date date not null, start_time time without time zone, end_time time without time zone, location text, description text, visible_to jsonb default '{"type": "all"}'::jsonb not null, is_recurring boolean default false not null, recurrence_rule text, notify_team boolean default false not null, created_at timestamp with time zone default now() not null, updated_at timestamp with time zone default now() not null);
alter table public.team_events add constraint team_events_pkey PRIMARY KEY (id);
alter table public.team_events add constraint team_events_event_type_check CHECK ((event_type = ANY (ARRAY['regatta'::text, 'team_meal'::text, 'meeting'::text, 'erg_testing'::text, 'strength'::text, 'rest_day'::text, 'travel'::text, 'other'::text])));
alter table public.team_events add constraint team_events_coach_id_fkey FOREIGN KEY (coach_id) REFERENCES profiles(id) ON DELETE CASCADE;
alter table public.team_events add constraint team_events_team_id_fkey FOREIGN KEY (team_id) REFERENCES teams(id) ON DELETE CASCADE;
alter table public.team_events enable row level security;
create policy athletes_view_events on public.team_events as PERMISSIVE for SELECT to public using (((EXISTS ( SELECT 1 FROM team_members WHERE ((team_members.team_id = team_events.team_id) AND (team_members.user_id = auth.uid())))) AND ((visible_to ->> 'type'::text) <> 'coaches_only'::text)));
create policy coaches_manage_own_events on public.team_events as PERMISSIVE for ALL to public using (((coach_id = auth.uid()) OR (EXISTS ( SELECT 1 FROM teams WHERE ((teams.id = team_events.team_id) AND (teams.coach_id = auth.uid())))) OR (EXISTS ( SELECT 1 FROM team_coaches WHERE ((team_coaches.team_id = team_events.team_id) AND (team_events.coach_id = auth.uid()) AND (team_coaches.role = 'head_coach'::text))))));

create table public.parent_contacts (id uuid default gen_random_uuid() not null, team_id uuid not null, athlete_id uuid not null, parent_name text not null, parent_email text not null, relationship text default 'Guardian'::text, opted_in boolean default true, created_at timestamp with time zone default now());
alter table public.parent_contacts add constraint parent_contacts_team_id_athlete_id_parent_email_key UNIQUE (team_id, athlete_id, parent_email);
alter table public.parent_contacts add constraint parent_contacts_pkey PRIMARY KEY (id);
alter table public.parent_contacts add constraint parent_contacts_athlete_id_fkey FOREIGN KEY (athlete_id) REFERENCES profiles(id) ON DELETE CASCADE;
alter table public.parent_contacts add constraint parent_contacts_team_id_fkey FOREIGN KEY (team_id) REFERENCES teams(id) ON DELETE CASCADE;
alter table public.parent_contacts enable row level security;
create policy athlete_view_own_parent_contact on public.parent_contacts as PERMISSIVE for SELECT to public using ((athlete_id = auth.uid()));
create policy coach_manage_parent_contacts on public.parent_contacts as PERMISSIVE for ALL to public using ((EXISTS ( SELECT 1 FROM teams WHERE ((teams.id = parent_contacts.team_id) AND (teams.coach_id = auth.uid())))));

create table public.parent_email_settings (id uuid default gen_random_uuid() not null, team_id uuid not null, enabled boolean default false, send_day text default 'Sunday'::text, send_hour integer default 18, team_note text, updated_at timestamp with time zone default now());
alter table public.parent_email_settings add constraint parent_email_settings_team_id_key UNIQUE (team_id);
alter table public.parent_email_settings add constraint parent_email_settings_pkey PRIMARY KEY (id);
alter table public.parent_email_settings add constraint parent_email_settings_team_id_fkey FOREIGN KEY (team_id) REFERENCES teams(id) ON DELETE CASCADE;
alter table public.parent_email_settings enable row level security;

create table public.push_subscriptions (id uuid default gen_random_uuid() not null, user_id uuid not null, endpoint text not null, p256dh text not null, auth text not null, created_at timestamp with time zone default now() not null);
alter table public.push_subscriptions add constraint push_subscriptions_pkey PRIMARY KEY (id);
alter table public.push_subscriptions enable row level security;

-- Supabase's standard grants: the API roles can reach every table, and RLS decides.
-- Added Dec 11 2026 (read from the live database) for the make-up, polls and shout-out migrations.
create table public.practice_entries (id uuid default gen_random_uuid() not null, team_id uuid not null, lineup_id uuid, practice_date date not null, boat_id uuid, status text default 'pending'::text, coach_notes text, created_at timestamp with time zone default now(), updated_at timestamp with time zone default now(), workout_description text, workout_published_at timestamp with time zone, created_by uuid);
alter table public.practice_entries add constraint practice_entries_pkey PRIMARY KEY (id);
alter table public.practice_entries add constraint practice_entries_status_check CHECK ((status = ANY (ARRAY['pending'::text, 'logged'::text])));
alter table public.practice_entries enable row level security;
create policy "Members view practice entries" on public.practice_entries as PERMISSIVE for SELECT to public using (((EXISTS ( SELECT 1 FROM team_members WHERE ((team_members.team_id = practice_entries.team_id) AND (team_members.user_id = auth.uid())))) OR (EXISTS ( SELECT 1 FROM teams WHERE ((teams.id = practice_entries.team_id) AND (teams.coach_id = auth.uid()))))));
create policy "Coaches manage practice entries" on public.practice_entries as PERMISSIVE for ALL to public using ((EXISTS ( SELECT 1 FROM teams WHERE ((teams.id = practice_entries.team_id) AND (teams.coach_id = auth.uid())))));
create table public.erg_assignments (id uuid default gen_random_uuid() not null, team_id uuid not null, coach_id uuid not null, title text not null, description text, pieces jsonb default '[]'::jsonb, assigned_to jsonb default '[]'::jsonb, scheduled_date date, deadline timestamp with time zone, notes text, video_url text, status text default 'active'::text, created_at timestamp with time zone default now());
alter table public.erg_assignments add constraint erg_assignments_pkey PRIMARY KEY (id);
alter table public.erg_assignments enable row level security;
create policy "Coaches manage their team assignments" on public.erg_assignments as PERMISSIVE for ALL to public using ((team_id IN ( SELECT teams.id FROM teams WHERE (teams.coach_id = auth.uid()))));
create table public.erg_assignment_results (id uuid default gen_random_uuid() not null, assignment_id uuid not null, athlete_id uuid not null, status text default 'pending'::text, erg_score_id uuid, manual_pieces jsonb, completion_notes text, logged_by_user_id uuid, logged_by_role text, completed_at timestamp with time zone, created_at timestamp with time zone default now());
alter table public.erg_assignment_results add constraint erg_assignment_results_pkey PRIMARY KEY (id);
alter table public.erg_assignment_results add constraint erg_assignment_results_assignment_id_athlete_id_key UNIQUE (assignment_id, athlete_id);
alter table public.erg_assignment_results enable row level security;
create policy athlete_select_own on public.erg_assignment_results as PERMISSIVE for SELECT to public using ((athlete_id = auth.uid()));
create table public.erg_scores (id uuid default gen_random_uuid() not null, team_id uuid, user_id uuid, test_type text not null, time_seconds integer, total_meters integer, avg_split_seconds numeric(8,2), watts numeric(8,2), watts_per_kg numeric(6,3), recorded_at date default CURRENT_DATE not null, notes text, created_at timestamp with time zone default now(), created_by uuid, source text default 'manual'::text, is_verified boolean default false not null, to_leaderboard boolean default false not null);
alter table public.erg_scores add constraint erg_scores_pkey PRIMARY KEY (id);
alter table public.erg_scores add constraint erg_scores_test_type_check CHECK ((test_type = ANY (ARRAY['2k'::text, '5k'::text, '6k'::text, '10k'::text, '60min'::text, 'custom'::text])));
alter table public.erg_scores enable row level security;
create policy erg_scores_insert_own_or_coach on public.erg_scores as PERMISSIVE for INSERT to authenticated with check ((((user_id = auth.uid()) OR is_team_coach(auth.uid(), team_id)) AND (is_verified IS NOT TRUE)));
create policy erg_scores_select_public_or_team on public.erg_scores as PERMISSIVE for SELECT to public using ((((is_verified = true) AND (to_leaderboard = true)) OR (user_id = auth.uid()) OR is_team_member(auth.uid(), team_id) OR is_team_coach(auth.uid(), team_id)));
create table public.team_board_posts (id uuid default gen_random_uuid() not null, team_id uuid, author_id uuid, parent_id uuid, category text default 'general'::text, content text not null, is_pinned boolean default false, is_edited boolean default false, created_at timestamp with time zone default now(), updated_at timestamp with time zone default now());
alter table public.team_board_posts add constraint team_board_posts_pkey PRIMARY KEY (id);
alter table public.team_board_posts add constraint team_board_posts_category_check CHECK ((category = ANY (ARRAY['announcement'::text, 'lineup'::text, 'general'::text])));
alter table public.team_board_posts enable row level security;
create policy team_board_posts_select_team on public.team_board_posts as PERMISSIVE for SELECT to authenticated using ((is_team_member(auth.uid(), team_id) OR is_team_coach(auth.uid(), team_id)));
create policy team_board_posts_insert_member_as_self on public.team_board_posts as PERMISSIVE for INSERT to authenticated with check (((author_id = auth.uid()) AND (is_team_member(auth.uid(), team_id) OR is_team_coach(auth.uid(), team_id))));
create policy team_board_posts_update_author on public.team_board_posts as PERMISSIVE for UPDATE to authenticated using ((author_id = auth.uid())) with check ((author_id = auth.uid()));
create policy team_board_posts_delete_author_or_coach on public.team_board_posts as PERMISSIVE for DELETE to authenticated using (((author_id = auth.uid()) OR is_team_coach(auth.uid(), team_id)));
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT ALL ON ALL TABLES IN SCHEMA public TO anon, authenticated, service_role;
GRANT ALL ON ALL FUNCTIONS IN SCHEMA public TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON FUNCTIONS TO anon, authenticated, service_role;
