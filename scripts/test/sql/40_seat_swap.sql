-- Seat swap: an athlete gives up a seat, a coach puts a sub in.
-- Uses the people and team set up in 10_checks.sql, plus Dev and Eve.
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
\set DEV '''00000000-0000-0000-0000-0000000000a3'''
\set EVE '''00000000-0000-0000-0000-0000000000a4'''
\set OUT '''00000000-0000-0000-0000-00000000000b'''
\set L1 '''20000000-0000-0000-0000-000000000001'''
\set L2 '''20000000-0000-0000-0000-000000000002'''
\set LOLD '''20000000-0000-0000-0000-000000000003'''
\set LDRAFT '''20000000-0000-0000-0000-000000000004'''

RESET ROLE;
INSERT INTO auth.users VALUES (:DEV), (:EVE);
INSERT INTO public.profiles (id, full_name, username, role) VALUES (:DEV, 'Dev Rao', 'dev', 'athlete'), (:EVE, '', 'eve', 'athlete');
INSERT INTO public.team_members (team_id, user_id) VALUES (:T, :DEV), (:T, :EVE);
INSERT INTO public.boat_lineups (id, team_id, name, boat_class, seats, published_at, practice_date) VALUES
  (:L1, :T, 'Varsity 2x', '2x', jsonb_build_array(
     jsonb_build_object('seat_number', 1, 'user_id', :ADA, 'name', 'Ada', 'rationale', 'strong'),
     jsonb_build_object('seat_number', 2, 'user_id', :BEN, 'name', 'Ben')), now(), team_local_date(:T)),
  (:L2, :T, 'Single', '1x', jsonb_build_array(jsonb_build_object('seat_number', 1, 'user_id', :EVE, 'name', 'eve')),
     now(), team_local_date(:T)),
  (:LOLD, :T, 'Old', '1x', jsonb_build_array(jsonb_build_object('seat_number', 1, 'user_id', :ADA, 'name', 'Ada')),
     now(), team_local_date(:T) - 1),
  (:LDRAFT, :T, 'Draft', '1x', jsonb_build_array(jsonb_build_object('seat_number', 1, 'user_id', :ADA, 'name', 'Ada')),
     NULL, team_local_date(:T));
SET ROLE authenticated;

-- Giving up a seat
SELECT pg_temp.as_user(:ADA);
SELECT pg_temp.expect(public.request_seat_swap(:LOLD, NULL) = 'past', 'a seat in a past practice cannot be given up');
SELECT pg_temp.expect(public.request_seat_swap(:LDRAFT, NULL) = 'not_published', 'a seat in an unpublished lineup cannot be given up');
SELECT pg_temp.expect(public.request_seat_swap(:L2, NULL) = 'not_in_lineup', 'you can only give up your own seat');
SELECT pg_temp.expect(public.request_seat_swap(:L1, '  dentist  ') = 'requested', 'an athlete gives up their seat');
SELECT pg_temp.expect(public.request_seat_swap(:L1, NULL) = 'already', 'asking twice keeps one request');
SELECT pg_temp.expect((SELECT seat_number = 1 AND note = 'dentist' AND status = 'open' FROM public.seat_swap_requests),
  'the request records the seat and a trimmed note');
SELECT pg_temp.as_user(:OUT);
SELECT pg_temp.expect(public.request_seat_swap(:L1, NULL) = 'not_in_lineup', 'someone off the team gets nothing back');
SELECT pg_temp.expect((SELECT count(*) = 0 FROM public.seat_swap_requests), 'people off the team cannot see seat swaps');

-- Nobody writes the table directly
SELECT pg_temp.as_user(:ADA);
DO $$ BEGIN
  UPDATE public.seat_swap_requests SET status = 'filled';
  RAISE EXCEPTION 'FAIL: an athlete marked their own seat filled';
EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'PASS  athletes cannot change a request directly';
END $$;

-- Only a coach fills it
DO $$ BEGIN
  PERFORM public.fill_seat_swap((SELECT id FROM public.seat_swap_requests), '00000000-0000-0000-0000-0000000000a3');
  RAISE EXCEPTION 'FAIL: an athlete filled a seat';
EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'PASS  athletes cannot pick their own sub';
END $$;
DO $$ BEGIN
  UPDATE public.boat_lineups SET seats = '[]';
  IF EXISTS (SELECT 1 FROM public.boat_lineups WHERE seats = '[]') THEN RAISE EXCEPTION 'FAIL: an athlete edited a lineup'; END IF;
  RAISE NOTICE 'PASS  athletes still cannot edit lineups';
END $$;

SELECT pg_temp.as_user(:COACH);
SELECT pg_temp.expect(public.fill_seat_swap((SELECT id FROM public.seat_swap_requests), :OUT) = 'sub_not_on_team',
  'the sub has to be on the team');
SELECT pg_temp.expect(public.fill_seat_swap((SELECT id FROM public.seat_swap_requests), :EVE) = 'sub_busy',
  'someone already in a boat that day cannot be the sub');
SELECT pg_temp.expect(public.fill_seat_swap((SELECT id FROM public.seat_swap_requests), :DEV) = 'filled',
  'a coach puts a free athlete in the seat');
SELECT pg_temp.expect((SELECT seats->0 = jsonb_build_object('seat_number', 1, 'user_id', :DEV, 'name', 'Dev Rao')
  AND seats->1->>'user_id' = :BEN FROM public.boat_lineups WHERE id = :L1),
  'the sub takes the same seat, the rest of the boat is unchanged and the old reason is dropped');
SELECT pg_temp.expect((SELECT status = 'filled' AND sub_user_id = :DEV AND resolved_by = :COACH FROM public.seat_swap_requests),
  'the request is marked filled with who did it');
SELECT pg_temp.expect(public.fill_seat_swap((SELECT id FROM public.seat_swap_requests), :EVE) = 'not_open',
  'a filled seat cannot be filled twice');

-- Taking it back, and a seat edited in the meantime
SELECT pg_temp.as_user(:BEN);
SELECT pg_temp.expect(public.request_seat_swap(:L1, NULL) = 'requested', 'Ben gives up a seat');
SELECT pg_temp.as_user(:ADA);
DO $$ BEGIN
  PERFORM public.cancel_seat_swap((SELECT id FROM public.seat_swap_requests WHERE status = 'open'));
  RAISE EXCEPTION 'FAIL: Ada cancelled Ben''s request';
EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'PASS  only the athlete or a coach can take a request back';
END $$;
SELECT pg_temp.as_user(:BEN);
SELECT pg_temp.expect(public.cancel_seat_swap((SELECT id FROM public.seat_swap_requests WHERE status = 'open')) = 'cancelled',
  'the athlete can take it back');
SELECT pg_temp.expect(public.request_seat_swap(:L1, NULL) = 'requested', 'and ask again later');
SELECT pg_temp.as_user(:COACH);
UPDATE public.boat_lineups SET seats = jsonb_build_array(
  jsonb_build_object('seat_number', 1, 'user_id', :BEN, 'name', 'Ben'),
  jsonb_build_object('seat_number', 2, 'user_id', :DEV, 'name', 'Dev Rao')) WHERE id = :L1;
SELECT pg_temp.expect(public.fill_seat_swap((SELECT id FROM public.seat_swap_requests WHERE status = 'open'), :COX) = 'seat_changed',
  'if the coach moved people since, the swap stops instead of filling the wrong seat');
SELECT pg_temp.expect(public.cancel_seat_swap((SELECT id FROM public.seat_swap_requests WHERE status = 'open')) = 'cancelled',
  'a coach can dismiss a request');
\echo 'Database checks for seat swap passed'
