-- Behaviour checks for the new migrations. Each failure raises, so psql
-- with ON_ERROR_STOP exits non-zero. People:
--   c = coach of team T, a1 and a2 = athletes on T, x = cox on T,
--   o = outsider, f = o's friend.
\set ON_ERROR_STOP on
SET client_min_messages = notice;

CREATE FUNCTION pg_temp.as_user(u uuid) RETURNS void LANGUAGE sql AS
  $$ SELECT set_config('request.jwt.claim.sub', u::text, false); $$;
CREATE FUNCTION pg_temp.expect(cond boolean, what text) RETURNS void LANGUAGE plpgsql AS
  $$ BEGIN IF cond IS NOT TRUE THEN RAISE EXCEPTION 'FAIL: %', what; END IF; RAISE NOTICE 'PASS  %', what; END $$;

INSERT INTO auth.users VALUES
  ('00000000-0000-0000-0000-00000000000c'), ('00000000-0000-0000-0000-0000000000a1'),
  ('00000000-0000-0000-0000-0000000000a2'), ('00000000-0000-0000-0000-00000000000b'),
  ('00000000-0000-0000-0000-00000000000f'), ('00000000-0000-0000-0000-0000000000cc');
INSERT INTO public.profiles (id, full_name, role, is_coxswain) VALUES
  ('00000000-0000-0000-0000-00000000000c', 'Coach Kim', 'coach', false),
  ('00000000-0000-0000-0000-0000000000a1', 'Ada', 'athlete', false),
  ('00000000-0000-0000-0000-0000000000a2', 'Ben', 'athlete', false),
  ('00000000-0000-0000-0000-0000000000cc', 'Cox Lee', 'coxswain', true),
  ('00000000-0000-0000-0000-00000000000b', 'Outsider', 'athlete', false),
  ('00000000-0000-0000-0000-00000000000f', 'Friend', 'athlete', false);
INSERT INTO public.teams (id, name, coach_id) VALUES
  ('10000000-0000-0000-0000-000000000001', 'Team T', '00000000-0000-0000-0000-00000000000c');
INSERT INTO public.team_members (team_id, user_id) VALUES
  ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000a1'),
  ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000a2'),
  ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000cc');

SET ROLE authenticated;

-- ── Team calendar feed ──────────────────────────────────────────────────────
SELECT pg_temp.as_user('00000000-0000-0000-0000-0000000000a1');
DO $$ BEGIN
  INSERT INTO public.team_calendar_feeds (team_id) VALUES ('10000000-0000-0000-0000-000000000001');
  RAISE EXCEPTION 'FAIL: an athlete could turn on the calendar link';
EXCEPTION WHEN insufficient_privilege OR check_violation THEN RAISE NOTICE 'PASS  athletes cannot turn on the calendar link';
END $$;
SELECT pg_temp.as_user('00000000-0000-0000-0000-00000000000c');
INSERT INTO public.team_calendar_feeds (team_id) VALUES ('10000000-0000-0000-0000-000000000001');
SELECT pg_temp.expect((SELECT token ~ '^[0-9a-f]{64}$' FROM public.team_calendar_feeds), 'a new link gets a 64-character token');
SELECT pg_temp.as_user('00000000-0000-0000-0000-0000000000a2');
SELECT pg_temp.expect((SELECT count(*) = 1 FROM public.team_calendar_feeds), 'team members can see the link');
SELECT pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
SELECT pg_temp.expect((SELECT count(*) = 0 FROM public.team_calendar_feeds), 'outsiders cannot see the link');

-- ── Planned absences ────────────────────────────────────────────────────────
SELECT pg_temp.as_user('00000000-0000-0000-0000-0000000000a1');
INSERT INTO public.planned_absences (team_id, user_id, start_date, end_date, reason)
  VALUES ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000a1', '2026-12-14', '2026-12-16', 'exam');
SELECT pg_temp.expect((SELECT count(*) = 1 FROM public.planned_absences), 'an athlete can add days they will miss');
DO $$ BEGIN
  INSERT INTO public.planned_absences (team_id, user_id, start_date, end_date, reason)
    VALUES ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000a2', '2026-12-14', '2026-12-14', 'exam');
  RAISE EXCEPTION 'FAIL: an athlete could add an absence for a teammate';
EXCEPTION WHEN insufficient_privilege OR check_violation THEN RAISE NOTICE 'PASS  athletes cannot add absences for teammates';
END $$;
DO $$ BEGIN
  INSERT INTO public.planned_absences (team_id, user_id, start_date, end_date, reason)
    VALUES ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000a1', '2026-12-16', '2026-12-14', 'exam');
  RAISE EXCEPTION 'FAIL: an end date before the start was accepted';
EXCEPTION WHEN check_violation THEN RAISE NOTICE 'PASS  end date must not be before the start';
END $$;
DO $$ BEGIN
  INSERT INTO public.planned_absences (team_id, user_id, start_date, end_date, reason)
    VALUES ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000a1', '2026-12-01', '2027-03-01', 'travel');
  RAISE EXCEPTION 'FAIL: a 90-day absence was accepted';
EXCEPTION WHEN check_violation THEN RAISE NOTICE 'PASS  absences are capped at 60 days';
END $$;
SELECT pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
DO $$ BEGIN
  INSERT INTO public.planned_absences (team_id, user_id, start_date, end_date, reason)
    VALUES ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000b', '2026-12-14', '2026-12-14', 'exam');
  RAISE EXCEPTION 'FAIL: an outsider could add an absence to a team';
EXCEPTION WHEN insufficient_privilege OR check_violation THEN RAISE NOTICE 'PASS  outsiders cannot add absences to a team';
END $$;
SELECT pg_temp.expect((SELECT count(*) = 0 FROM public.planned_absences), 'outsiders cannot see absences');
SELECT pg_temp.as_user('00000000-0000-0000-0000-00000000000c');
SELECT pg_temp.expect((SELECT count(*) = 1 FROM public.planned_absences), 'the coach sees the team''s absences');

-- ── Coach alert log ─────────────────────────────────────────────────────────
RESET ROLE;
INSERT INTO public.coach_alert_log (team_id, alert_date, kind) VALUES ('10000000-0000-0000-0000-000000000001', '2026-12-11', 'no_show');
DO $$ BEGIN
  INSERT INTO public.coach_alert_log (team_id, alert_date, kind) VALUES ('10000000-0000-0000-0000-000000000001', '2026-12-11', 'no_show');
  RAISE EXCEPTION 'FAIL: the same alert was logged twice';
EXCEPTION WHEN unique_violation THEN RAISE NOTICE 'PASS  one no-show alert per team per day';
END $$;
SELECT pg_temp.expect((SELECT time_zone = 'America/New_York' FROM public.teams), 'teams default to Eastern time');
SET ROLE authenticated;

-- ── In-app notifications ────────────────────────────────────────────────────
SELECT pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
DO $$ BEGIN
  INSERT INTO public.notifications (user_id, type, title, body)
    VALUES ('00000000-0000-0000-0000-0000000000a1', 'message', 'From your coach', 'fake');
  RAISE EXCEPTION 'FAIL: a user wrote a notification to someone else';
EXCEPTION WHEN insufficient_privilege OR check_violation THEN RAISE NOTICE 'PASS  users cannot write notifications to others';
END $$;
SELECT pg_temp.expect(NOT public.notify_user('00000000-0000-0000-0000-00000000000f', 'friend_request'),
  'no friend request notice without a request');
INSERT INTO public.friendships (user_id, friend_id, status)
  VALUES ('00000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-00000000000f', 'pending');
SELECT pg_temp.expect(public.notify_user('00000000-0000-0000-0000-00000000000f', 'friend_request'),
  'a real friend request sends its notice');
SELECT pg_temp.expect(NOT public.notify_user('00000000-0000-0000-0000-00000000000f', 'friend_request'),
  'the same notice is not repeated within a minute');
SELECT pg_temp.expect(NOT public.notify_user('00000000-0000-0000-0000-00000000000f', 'message'),
  'unknown kinds are refused');
SELECT pg_temp.expect(NOT public.notify_user('00000000-0000-0000-0000-0000000000a1', 'practice_results', '10000000-0000-0000-0000-000000000001'),
  'outsiders cannot send practice results to a team');
SELECT pg_temp.as_user('00000000-0000-0000-0000-0000000000a2');
SELECT pg_temp.expect(NOT public.notify_user('00000000-0000-0000-0000-0000000000a1', 'practice_results', '10000000-0000-0000-0000-000000000001'),
  'a rower who is not a cox cannot send practice results');
SELECT pg_temp.as_user('00000000-0000-0000-0000-0000000000cc');
SELECT pg_temp.expect(public.notify_user('00000000-0000-0000-0000-0000000000a1', 'practice_results', '10000000-0000-0000-0000-000000000001'),
  'the team''s cox can send practice results');
SELECT pg_temp.as_user('00000000-0000-0000-0000-00000000000f');
SELECT pg_temp.expect((SELECT body FROM public.notifications WHERE type = 'friend_request') = 'Outsider sent you a friend request.',
  'the text is written by the database, not the sender');
SELECT pg_temp.expect((SELECT count(*) = 1 FROM public.notifications), 'each person only sees their own notifications');
RESET ROLE;
SELECT pg_temp.expect(NOT has_function_privilege('anon', 'public.notify_user(uuid, text, uuid)', 'EXECUTE'),
  'signed-out visitors cannot call notify_user');

-- ── Whoop jobs (no pg_cron here: the migration must be a no-op) ────────────
SELECT pg_temp.expect(to_regnamespace('cron') IS NULL, 'whoop migration ran without pg_cron');

\echo 'Database checks for the coach tools passed'
