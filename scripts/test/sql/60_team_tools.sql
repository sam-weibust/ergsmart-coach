-- Make-up workouts, captains, polls, PR shout-outs and the cox race plan.
-- Uses the people and team set up in 10_checks.sql.
\set ON_ERROR_STOP on
CREATE FUNCTION pg_temp.as_user(u uuid) RETURNS void LANGUAGE sql AS
  $$ SELECT set_config('request.jwt.claim.sub', u::text, false); $$;
CREATE FUNCTION pg_temp.expect(cond boolean, what text) RETURNS void LANGUAGE plpgsql AS
  $$ BEGIN IF cond IS NOT TRUE THEN RAISE EXCEPTION 'FAIL: %', what; END IF; RAISE NOTICE 'PASS  %', what; END $$;
\set T '''10000000-0000-0000-0000-000000000001'''
\set COACH '''00000000-0000-0000-0000-00000000000c'''
\set ADA '''00000000-0000-0000-0000-0000000000a1'''
\set BEN '''00000000-0000-0000-0000-0000000000a2'''
\set COX '''00000000-0000-0000-0000-0000000000cc'''
\set OUT '''00000000-0000-0000-0000-00000000000b'''
\set RL '''30000000-0000-0000-0000-000000000001'''

RESET ROLE;
DELETE FROM public.attendance; DELETE FROM public.planned_absences;
SELECT public.team_local_date(:T) AS today \gset
INSERT INTO public.practice_entries (team_id, practice_date, workout_description, workout_published_at)
  VALUES (:T, :'today'::date - 2, '3 x 2k at rate 24', now());
INSERT INTO public.erg_assignments (id, team_id, coach_id, title, description, assigned_to, scheduled_date)
  VALUES ('40000000-0000-0000-0000-000000000001', :T, :COACH, '60 min steady', 'UT2', '["team"]', :'today'::date - 1);
-- Too old to owe: eight days back
INSERT INTO public.practice_entries (team_id, practice_date, workout_description, workout_published_at)
  VALUES (:T, :'today'::date - 8, 'Old piece', now());
INSERT INTO public.attendance (user_id, team_id, date, status) VALUES
  (:ADA, :T, :'today'::date - 2, 'absent'), (:ADA, :T, :'today'::date - 8, 'absent'),
  (:BEN, :T, :'today'::date - 2, 'present');
INSERT INTO public.planned_absences (team_id, user_id, start_date, end_date, reason)
  VALUES (:T, :BEN, :'today'::date - 1, :'today'::date - 1, 'exam');

-- ── Make-up workouts ────────────────────────────────────────────────────────
SET ROLE authenticated;
SELECT pg_temp.as_user(:COACH);
SELECT public.team_makeups(:T) AS mk \gset
SELECT pg_temp.expect(jsonb_array_length(:'mk'::jsonb) = 2, 'the coach sees two make-ups owed (got ' || jsonb_array_length(:'mk'::jsonb) || ')');
SELECT pg_temp.expect(EXISTS (SELECT 1 FROM jsonb_array_elements(:'mk'::jsonb) r WHERE r->>'name' = 'Ada'
  AND r->>'detail' = '3 x 2k at rate 24' AND r->>'status' = 'owed'), 'a missed practice with a posted workout is owed');
SELECT pg_temp.expect(EXISTS (SELECT 1 FROM jsonb_array_elements(:'mk'::jsonb) r WHERE r->>'name' = 'Ben'
  AND r->>'title' = '60 min steady'), 'a planned absence on an erg workout day is owed too');
SELECT pg_temp.expect(NOT EXISTS (SELECT 1 FROM jsonb_array_elements(:'mk'::jsonb) r
  WHERE (r->>'missed_date')::date < :'today'::date - 6), 'misses older than a week drop off');

SELECT pg_temp.as_user(:BEN);
SELECT pg_temp.expect(jsonb_array_length(public.team_makeups(:T)) = 1, 'an athlete sees only their own make-up');
RESET ROLE;
INSERT INTO public.erg_assignment_results (assignment_id, athlete_id, status, completed_at)
  VALUES ('40000000-0000-0000-0000-000000000001', :BEN, 'completed', now());
SET ROLE authenticated; SELECT pg_temp.as_user(:BEN);
SELECT pg_temp.expect(jsonb_array_length(public.team_makeups(:T)) = 0, 'logging the erg workout clears the make-up');

SELECT pg_temp.as_user(:ADA);
SELECT pg_temp.expect(public.finish_makeup(:T, :'today'::date - 3, 'x') = 'not_owed', 'you cannot finish a make-up you do not owe');
SELECT pg_temp.expect(public.finish_makeup(:T, :'today'::date - 2, '  Did it on the erg at home  ') = 'done', 'an athlete marks a make-up done');
SELECT pg_temp.expect((public.team_makeups(:T)->0->>'status') = 'done'
  AND (public.team_makeups(:T)->0->>'note') = 'Did it on the erg at home', 'it reads done, with the note');
SELECT pg_temp.as_user(:OUT);
DO $$ BEGIN
  PERFORM public.team_makeups('10000000-0000-0000-0000-000000000001');
  RAISE EXCEPTION 'FAIL: an outsider read the make-ups';
EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'PASS  people off the team cannot see make-ups';
END $$;
DO $$ BEGIN
  PERFORM 1 FROM public.makeup_workouts;
  RAISE EXCEPTION 'FAIL: the make-up table can be read directly';
EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'PASS  the make-up table is only reached through the app''s calls';
END $$;
SELECT pg_temp.as_user(:ADA);
DO $$ BEGIN
  PERFORM public.excuse_makeup('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000a1', current_date);
  RAISE EXCEPTION 'FAIL: an athlete excused a make-up';
EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'PASS  only coaches excuse make-ups';
END $$;
SELECT pg_temp.as_user(:COACH);
SELECT pg_temp.expect(public.excuse_makeup(:T, :ADA, :'today'::date - 2) = 'excused', 'a coach excuses a make-up');
SELECT pg_temp.expect((public.team_makeups(:T)->0->>'status') = 'excused', 'it reads excused');
SELECT pg_temp.expect(public.excuse_makeup(:T, :ADA, :'today'::date - 2, false) = 'cleared', 'the coach can take the excuse back');
SELECT pg_temp.expect((public.team_makeups(:T)->0->>'status') = 'owed', 'and it is owed again');

-- ── Captains ────────────────────────────────────────────────────────────────
SELECT pg_temp.as_user(:BEN);
DO $$ BEGIN
  PERFORM public.boathouse_code('10000000-0000-0000-0000-000000000001');
  RAISE EXCEPTION 'FAIL: an athlete who is not a captain opened the check-in screen';
EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'PASS  athletes who are not captains cannot open check-in';
END $$;
DO $$ BEGIN
  INSERT INTO public.team_captains (team_id, user_id) VALUES ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000a2');
  RAISE EXCEPTION 'FAIL: an athlete made themselves captain';
EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'PASS  athletes cannot make themselves captain';
END $$;
SELECT pg_temp.as_user(:COACH);
DO $$ BEGIN
  INSERT INTO public.team_captains (team_id, user_id, added_by) VALUES ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000b', auth.uid());
  RAISE EXCEPTION 'FAIL: someone off the roster was made captain';
EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'PASS  only people on the roster can be captain';
END $$;
INSERT INTO public.team_captains (team_id, user_id, added_by) VALUES (:T, :BEN, :COACH);
SELECT pg_temp.as_user(:BEN);
SELECT pg_temp.expect(public.is_team_captain(:BEN, :T), 'the coach made Ben captain');
SELECT pg_temp.expect((public.boathouse_code(:T)->>'code') ~ '^\d{4}$', 'a captain opens the check-in screen');
SELECT pg_temp.expect(public.captain_mark_attendance(:T, :ADA, 'present') = 'marked', 'a captain takes attendance');
SELECT pg_temp.expect((SELECT status FROM public.attendance WHERE user_id = :ADA AND date = :'today'::date) = 'present'
  AND (SELECT marked_by FROM public.attendance WHERE user_id = :ADA AND date = :'today'::date) = :BEN, 'it shows who marked it');
SELECT pg_temp.expect(public.captain_mark_attendance(:T, :OUT, 'present') = 'not_on_team', 'a captain cannot mark someone off the team');
SELECT pg_temp.as_user(:ADA);
DO $$ BEGIN
  PERFORM public.captain_mark_attendance('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000a2', 'absent');
  RAISE EXCEPTION 'FAIL: a non-captain took attendance';
EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'PASS  athletes who are not captains cannot take attendance';
END $$;
SELECT pg_temp.expect((SELECT count(*) FROM public.team_captains) = 1, 'the team can see who its captains are');

-- Pinning someone else's post
RESET ROLE;
INSERT INTO public.team_board_posts (id, team_id, author_id, content)
  VALUES ('50000000-0000-0000-0000-000000000001', :T, :ADA, 'Van leaves at 6');
SET ROLE authenticated; SELECT pg_temp.as_user(:COX);
DO $$ BEGIN
  PERFORM public.set_board_post_pinned('50000000-0000-0000-0000-000000000001', true);
  RAISE EXCEPTION 'FAIL: a non-captain pinned a post';
EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'PASS  athletes who are not captains cannot pin posts';
END $$;
SELECT pg_temp.as_user(:BEN);
SELECT pg_temp.expect(public.set_board_post_pinned('50000000-0000-0000-0000-000000000001', true), 'a captain pins a teammate''s post');
SELECT pg_temp.as_user(:COACH);
SELECT pg_temp.expect(NOT public.set_board_post_pinned('50000000-0000-0000-0000-000000000001', false), 'a coach unpins it');
SELECT pg_temp.expect(NOT (SELECT is_pinned FROM public.team_board_posts WHERE content = 'Van leaves at 6'), 'and it is unpinned');

-- A captain taken off the roster loses the role
RESET ROLE; DELETE FROM public.team_members WHERE user_id = :BEN;
SET ROLE authenticated; SELECT pg_temp.as_user(:BEN);
SELECT pg_temp.expect(NOT public.is_team_captain(:BEN, :T), 'a captain who leaves the team is no longer captain');
RESET ROLE; INSERT INTO public.team_members (team_id, user_id) VALUES (:T, :BEN); SET ROLE authenticated;

-- ── Polls ───────────────────────────────────────────────────────────────────
SELECT pg_temp.as_user(:ADA);
DO $$ BEGIN
  INSERT INTO public.team_polls (team_id, author_id, question, options)
    VALUES ('10000000-0000-0000-0000-000000000001', auth.uid(), 'Pizza?', '["Yes","No"]');
  RAISE EXCEPTION 'FAIL: an athlete asked a poll';
EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'PASS  only coaches and captains ask polls';
END $$;
SELECT pg_temp.as_user(:BEN);
DO $$ BEGIN
  INSERT INTO public.team_polls (team_id, author_id, question, options)
    VALUES ('10000000-0000-0000-0000-000000000001', auth.uid(), 'One choice', '["Only"]');
  RAISE EXCEPTION 'FAIL: a poll with one answer was saved';
EXCEPTION WHEN insufficient_privilege OR check_violation THEN RAISE NOTICE 'PASS  a poll needs at least two answers';
END $$;
INSERT INTO public.team_polls (id, team_id, author_id, question, options)
  VALUES ('60000000-0000-0000-0000-000000000001', :T, :BEN, 'Saturday row: 7 or 8 AM?', '["7 AM","8 AM"]');
SELECT pg_temp.as_user(:ADA);
SELECT pg_temp.expect(public.vote_in_poll('60000000-0000-0000-0000-000000000001', 1) = 'voted', 'an athlete votes');
SELECT pg_temp.expect(public.vote_in_poll('60000000-0000-0000-0000-000000000001', 0) = 'voted', 'and can change the vote');
SELECT pg_temp.expect((SELECT choice FROM public.team_poll_votes WHERE user_id = :ADA) = 0, 'only the latest vote counts');
SELECT pg_temp.expect(public.vote_in_poll('60000000-0000-0000-0000-000000000001', 5) = 'bad_choice', 'a choice that is not on the poll is refused');
DO $$ BEGIN
  INSERT INTO public.team_poll_votes (poll_id, user_id, choice) VALUES ('60000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000a2', 1);
  RAISE EXCEPTION 'FAIL: a vote was written for someone else';
EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'PASS  votes cannot be written directly';
END $$;
SELECT pg_temp.as_user(:OUT);
SELECT pg_temp.expect(public.vote_in_poll('60000000-0000-0000-0000-000000000001', 0) = 'not_on_team', 'someone off the team cannot vote');
SELECT pg_temp.expect((SELECT count(*) FROM public.team_polls) = 0, 'someone off the team cannot see the poll');
SELECT pg_temp.as_user(:COACH);
SELECT pg_temp.expect((SELECT count(*) FROM public.team_poll_votes) = 1, 'the coach sees who voted');
UPDATE public.team_polls SET closes_at = now() - interval '1 minute' WHERE id = '60000000-0000-0000-0000-000000000001';
SELECT pg_temp.as_user(:COX);
SELECT pg_temp.expect(public.vote_in_poll('60000000-0000-0000-0000-000000000001', 1) = 'closed', 'a closed poll takes no more votes');

-- ── PR shout-outs ───────────────────────────────────────────────────────────
SELECT pg_temp.as_user(:ADA);
INSERT INTO public.erg_scores (team_id, user_id, test_type, time_seconds) VALUES (:T, :ADA, '2k', 405);
SELECT pg_temp.expect((SELECT count(*) FROM public.team_board_posts WHERE category = 'shout_out') = 0, 'a first 2k is not called a best');
INSERT INTO public.erg_scores (team_id, user_id, test_type, time_seconds) VALUES (:T, :ADA, '2k', 410);
SELECT pg_temp.expect((SELECT count(*) FROM public.team_board_posts WHERE category = 'shout_out') = 0, 'a slower 2k posts nothing');
INSERT INTO public.erg_scores (team_id, user_id, test_type, time_seconds) VALUES (:T, :ADA, '2k', 401);
SELECT pg_temp.expect((SELECT content FROM public.team_board_posts WHERE category = 'shout_out') = 'New 2k best for Ada: 6:41.0, down from 6:45.0.',
  'a new best posts a shout-out (' || coalesce((SELECT content FROM public.team_board_posts WHERE category = 'shout_out'), 'none') || ')');
SELECT pg_temp.expect((SELECT author_id FROM public.team_board_posts WHERE category = 'shout_out') = :ADA, 'it is posted in the athlete''s name');
INSERT INTO public.erg_scores (team_id, user_id, test_type, time_seconds, recorded_at) VALUES (:T, :ADA, '2k', 399, current_date - 30);
SELECT pg_temp.expect((SELECT count(*) FROM public.team_board_posts WHERE category = 'shout_out') = 1, 'an old score brought in later posts nothing');
INSERT INTO public.erg_scores (team_id, user_id, test_type, time_seconds) VALUES (:T, :ADA, '5k', 1100), (:T, :ADA, '5k', 1090);
SELECT pg_temp.expect((SELECT count(*) FROM public.team_board_posts WHERE category = 'shout_out') = 1, 'only 2k and 6k tests post');
RESET ROLE; UPDATE public.profiles SET share_pr_shoutouts = false WHERE id = :ADA; SET ROLE authenticated;
SELECT pg_temp.as_user(:ADA);
INSERT INTO public.erg_scores (team_id, user_id, test_type, time_seconds) VALUES (:T, :ADA, '2k', 395);
SELECT pg_temp.expect((SELECT count(*) FROM public.team_board_posts WHERE category = 'shout_out') = 1, 'an athlete who turned shout-outs off gets none');
RESET ROLE; DELETE FROM public.team_board_posts; DELETE FROM public.erg_scores; SET ROLE authenticated;

-- ── Cox race plan ───────────────────────────────────────────────────────────
RESET ROLE;
INSERT INTO public.race_lineups (id, team_id, race_name, race_date, boat_class, seats) VALUES
  (:RL, :T, 'Head of the Charles', current_date + 1, '4+', jsonb_build_array(
     jsonb_build_object('seat_number', 0, 'user_id', :COX, 'name', 'Cox Lee'),
     jsonb_build_object('seat_number', 1, 'user_id', :ADA, 'name', 'Ada')));
SET ROLE authenticated;
SELECT pg_temp.as_user(:ADA);
SELECT pg_temp.expect(public.save_race_plan(:RL, 'Big start', NULL, NULL, NULL, NULL) = 'not_allowed', 'a rower in the boat cannot write the plan');
SELECT pg_temp.as_user(:COX);
SELECT pg_temp.expect(public.save_race_plan(:RL, '3/4, 1/2, 3/4, full, 15 high', 'Settle to 32 at the bridge', 'Power 10 at Weld', '  ', NULL) = 'saved', 'the cox saves the plan');
SELECT pg_temp.expect((SELECT sprint_plan FROM public.race_plans WHERE race_lineup_id = :RL) IS NULL, 'blank parts are left empty');
SELECT pg_temp.as_user(:ADA);
SELECT pg_temp.expect((SELECT moves FROM public.race_plans) = 'Power 10 at Weld', 'the crew reads the plan');
SELECT pg_temp.as_user(:BEN);
SELECT pg_temp.expect((SELECT count(*) FROM public.race_plans) = 0, 'a teammate not in that boat does not see it');
DO $$ BEGIN
  INSERT INTO public.race_plans (race_lineup_id, team_id) VALUES ('30000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001');
  RAISE EXCEPTION 'FAIL: the plan table was written directly';
EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'PASS  the plan is only saved through the app''s call';
END $$;
SELECT pg_temp.as_user(:COACH);
SELECT pg_temp.expect(public.save_race_plan(:RL, 'Big start', 'Base 32', 'Power 10 at Weld', 'Last 500 all in', 'Bow ball') = 'saved', 'a coach can edit the plan');
SELECT pg_temp.expect((SELECT updated_by FROM public.race_plans) = :COACH, 'it shows who changed it last');
SELECT pg_temp.as_user(:OUT);
SELECT pg_temp.expect(public.save_race_plan(:RL, 'x', NULL, NULL, NULL, NULL) = 'not_allowed', 'someone off the team cannot write it');
RESET ROLE;
\echo 'Database checks: make-ups, captains, polls, shout-outs and race plans passed'
