-- Boathouse check-in: the screen, the code, and who may use them.
-- Uses the people and team set up in 10_checks.sql.
\set ON_ERROR_STOP on
CREATE FUNCTION pg_temp.as_user(u uuid) RETURNS void LANGUAGE sql AS
  $$ SELECT set_config('request.jwt.claim.sub', u::text, false); $$;
CREATE FUNCTION pg_temp.expect(cond boolean, what text) RETURNS void LANGUAGE plpgsql AS
  $$ BEGIN IF cond IS NOT TRUE THEN RAISE EXCEPTION 'FAIL: %', what; END IF; RAISE NOTICE 'PASS  %', what; END $$;
-- Moves the screen's code back in time, as if minutes had passed.
CREATE FUNCTION pg_temp.age_code(mins int) RETURNS void LANGUAGE sql AS
  $$ UPDATE public.team_checkin_codes SET rotated_at = rotated_at - make_interval(mins => mins); $$;

\set T '''10000000-0000-0000-0000-000000000001'''
\set COACH '''00000000-0000-0000-0000-00000000000c'''
\set ADA '''00000000-0000-0000-0000-0000000000a1'''
\set BEN '''00000000-0000-0000-0000-0000000000a2'''
\set COX '''00000000-0000-0000-0000-0000000000cc'''
\set OUT '''00000000-0000-0000-0000-00000000000b'''

DELETE FROM public.attendance;
SET ROLE authenticated;

-- Only coaches open the screen
SELECT pg_temp.as_user(:ADA);
DO $$ BEGIN
  PERFORM public.boathouse_code('10000000-0000-0000-0000-000000000001');
  RAISE EXCEPTION 'FAIL: an athlete opened the check-in screen';
EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'PASS  only coaches can open the check-in screen';
END $$;
DO $$ BEGIN
  PERFORM 1 FROM public.team_checkin_codes;
  RAISE EXCEPTION 'FAIL: an athlete could read the codes table';
EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'PASS  nobody can read the codes directly';
END $$;

SELECT pg_temp.as_user(:COACH);
SELECT (public.boathouse_code(:T)->>'code') AS c1 \gset
SELECT pg_temp.expect(:'c1' ~ '^\d{4}$', 'the screen shows a four-digit code');
SELECT pg_temp.expect((public.boathouse_code(:T)->>'code') = :'c1', 'the code holds steady for two minutes');
SELECT pg_temp.expect((public.boathouse_code(:T)->>'date')::date = public.team_local_date(:T), 'the screen shows the team''s date');

-- Typing the code
SELECT pg_temp.as_user(:ADA);
SELECT pg_temp.expect(public.check_in_with_code(:T, :'c1') = 'checked_in', 'the right code checks an athlete in');
SELECT pg_temp.expect(public.check_in_with_code(:T, :'c1') = 'already', 'a second try says already checked in');
SELECT pg_temp.expect((SELECT source FROM public.attendance WHERE user_id = :ADA) = 'boathouse_code', 'it is marked as a code check-in');
SELECT pg_temp.as_user(:OUT);
SELECT pg_temp.expect(public.check_in_with_code(:T, :'c1') = 'not_on_team', 'the code does not work for someone off the team');
SELECT pg_temp.as_user(:BEN);
SELECT public.check_in_with_code(:T, lpad((((:'c1')::int + 1) % 10000)::text, 4, '0')) AS r \gset
SELECT pg_temp.expect(:'r' = 'wrong_code', 'a wrong code is refused (got ' || :'r' || ')');
SELECT pg_temp.expect(public.check_in_with_code(:T, ' ' || substr(:'c1', 1, 2) || ' ' || substr(:'c1', 3) || ' ') = 'checked_in', 'spaces in the typed code are ignored');

-- An athlete who said they couldn't come and then shows up
RESET ROLE; DELETE FROM public.attendance WHERE user_id = :BEN;
INSERT INTO public.attendance (user_id, team_id, date, status) VALUES (:BEN, :T, public.team_local_date(:T), 'absent');
SET ROLE authenticated; SELECT pg_temp.as_user(:BEN);
SELECT pg_temp.expect(public.check_in_with_code(:T, :'c1') = 'checked_in', 'showing up replaces an earlier "can''t make it"');
SELECT pg_temp.expect((SELECT status FROM public.attendance WHERE user_id = :BEN) = 'present', 'and the day reads present');

-- Replying "I'll be there" is not arriving
RESET ROLE; DELETE FROM public.attendance WHERE user_id = :COX; SET ROLE authenticated;
SELECT pg_temp.as_user(:COX);
INSERT INTO public.attendance (user_id, team_id, date, status, source, arrived_at)
  VALUES (:COX, :T, public.team_local_date(:T), 'present', 'boathouse_code', now());
SELECT pg_temp.expect((SELECT arrived_at IS NULL AND source IS NULL FROM public.attendance WHERE user_id = :COX),
  'athletes cannot mark themselves arrived by writing the row directly');
UPDATE public.attendance SET arrived_at = now() WHERE user_id = :COX;
SELECT pg_temp.expect((SELECT arrived_at IS NULL FROM public.attendance WHERE user_id = :COX), 'nor by changing it later');
SELECT pg_temp.expect(public.check_in_with_code(:T, :'c1') = 'checked_in', 'after replying "I''ll be there", the code still checks them in');
SELECT pg_temp.expect((SELECT arrived_at IS NOT NULL FROM public.attendance WHERE user_id = :COX), 'and records the arrival');
UPDATE public.attendance SET status = 'absent' WHERE user_id = :COX;
SELECT pg_temp.expect((SELECT arrived_at IS NOT NULL FROM public.attendance WHERE user_id = :COX), 'a later reply in the app keeps the arrival');

-- Old codes stop working
RESET ROLE; SELECT pg_temp.age_code(2); SET ROLE authenticated;
SELECT pg_temp.as_user(:COACH);
SELECT (public.boathouse_code(:T)->>'code') AS c2 \gset
SELECT pg_temp.expect(:'c2' <> :'c1', 'a new code appears after two minutes');
RESET ROLE; DELETE FROM public.attendance WHERE user_id = :COX; SET ROLE authenticated;
SELECT pg_temp.as_user(:COX);
SELECT pg_temp.expect(public.check_in_with_code(:T, :'c1') = 'checked_in', 'the code before it still works for a minute');
RESET ROLE; DELETE FROM public.attendance WHERE user_id = :COX; SELECT pg_temp.age_code(1); SET ROLE authenticated;
SELECT pg_temp.expect(public.check_in_with_code(:T, :'c1') = 'wrong_code', 'after that minute it is refused');
SELECT pg_temp.expect(public.check_in_with_code(:T, :'c2') = 'checked_in', 'the new code works');
RESET ROLE; DELETE FROM public.attendance WHERE user_id = :COX; SELECT pg_temp.age_code(10); SET ROLE authenticated;
SELECT pg_temp.expect(public.check_in_with_code(:T, :'c2') = 'wrong_code', 'a code left on a closed screen expires');

-- Guessing from home is cut off
SELECT pg_temp.as_user(:COX);
RESET ROLE; DELETE FROM public.team_checkin_failures; SET ROLE authenticated;
SELECT public.check_in_with_code(:T, '0000'), public.check_in_with_code(:T, '0001'), public.check_in_with_code(:T, '0002'),
       public.check_in_with_code(:T, '0003'), public.check_in_with_code(:T, '0004');
SELECT pg_temp.as_user(:COACH);
SELECT (public.boathouse_code(:T)->>'code') AS c3 \gset
SELECT pg_temp.as_user(:COX);
SELECT pg_temp.expect(public.check_in_with_code(:T, :'c3') = 'too_many_tries', 'five wrong codes in ten minutes locks out even the right one');

-- Tapping a name on the screen
RESET ROLE; DELETE FROM public.attendance; SET ROLE authenticated;
SELECT pg_temp.as_user(:COACH);
SELECT pg_temp.expect(public.boathouse_check_in(:T, :BEN) = 'checked_in', 'a tap on a name checks that athlete in');
SELECT pg_temp.expect(public.boathouse_check_in(:T, :BEN) = 'already', 'a second tap says already in');
SELECT pg_temp.expect(public.boathouse_check_in(:T, :OUT) = 'not_on_team', 'the screen cannot check in someone off the team');
SELECT pg_temp.as_user(:BEN);
DO $$ BEGIN
  PERFORM public.boathouse_check_in('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000a1');
  RAISE EXCEPTION 'FAIL: an athlete checked in a teammate';
EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'PASS  athletes cannot check in teammates';
END $$;
SELECT pg_temp.expect(public.check_in_with_code(:T, NULL) = 'wrong_code', 'an empty code is refused');

-- Undo
SELECT pg_temp.as_user(:ADA);
INSERT INTO public.attendance (user_id, team_id, date, status, created_at)
  VALUES (:ADA, :T, public.team_local_date(:T), 'present', now() - interval '1 hour');
RESET ROLE; DELETE FROM public.team_checkin_failures; SET ROLE authenticated;
SELECT pg_temp.as_user(:COACH);
SELECT (public.boathouse_code(:T)->>'code') AS c4 \gset
SELECT pg_temp.as_user(:COX);
SELECT pg_temp.expect(public.check_in_with_code(:T, :'c4') = 'checked_in', 'the cox checks in by code from their phone');
SELECT pg_temp.as_user(:COACH);
SELECT pg_temp.expect(NOT public.boathouse_undo(:T, :COX), 'undo on the screen leaves a code check-in alone');
SELECT pg_temp.expect(public.boathouse_check_in(:T, :ADA) = 'checked_in', 'a tap checks in someone who had replied "I''ll be there"');
SELECT pg_temp.expect(public.boathouse_undo(:T, :BEN), 'undo removes a check-in the screen made');
SELECT pg_temp.expect(public.boathouse_undo(:T, :ADA), 'undo works on a tap after a reply');
RESET ROLE;
SELECT pg_temp.expect((SELECT status = 'present' AND arrived_at IS NULL FROM public.attendance WHERE user_id = :ADA),
  'and keeps their "I''ll be there" reply');
SELECT pg_temp.expect(NOT EXISTS (SELECT 1 FROM public.attendance WHERE user_id = :BEN), 'the screen-made row is gone');

SELECT pg_temp.expect(NOT has_function_privilege('anon', 'public.check_in_with_code(uuid, text)', 'EXECUTE'),
  'signed-out visitors cannot use the code');
UPDATE public.teams SET time_zone = 'Not/AZone';
SELECT pg_temp.expect(public.team_local_date('10000000-0000-0000-0000-000000000001') = (now() AT TIME ZONE 'America/New_York')::date,
  'a bad team time zone falls back to Eastern time');
UPDATE public.teams SET time_zone = 'America/New_York';

\echo 'Database checks for boathouse check-in passed'
