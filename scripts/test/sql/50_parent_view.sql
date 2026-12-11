-- Parent view: read-only, and only about the parent's own athlete.
-- Uses the people, team and lineups set up in 10_checks.sql and 40_seat_swap.sql.
\set ON_ERROR_STOP on
CREATE FUNCTION pg_temp.as_user(u uuid) RETURNS void LANGUAGE sql AS
  $$ SELECT set_config('request.jwt.claim.sub', u::text, false); $$;
CREATE FUNCTION pg_temp.expect(cond boolean, what text) RETURNS void LANGUAGE plpgsql AS
  $$ BEGIN IF cond IS NOT TRUE THEN RAISE EXCEPTION 'FAIL: %', what; END IF; RAISE NOTICE 'PASS  %', what; END $$;
\set T '''10000000-0000-0000-0000-000000000001'''
\set COACH '''00000000-0000-0000-0000-00000000000c'''
\set ADA '''00000000-0000-0000-0000-0000000000a1'''
\set BEN '''00000000-0000-0000-0000-0000000000a2'''
\set DEV '''00000000-0000-0000-0000-0000000000a3'''
\set OUT '''00000000-0000-0000-0000-00000000000b'''
\set MOM '''00000000-0000-0000-0000-0000000000d1'''
\set DAD '''00000000-0000-0000-0000-0000000000d2'''
\set FAKE '''00000000-0000-0000-0000-0000000000d3'''

RESET ROLE;
INSERT INTO auth.users (id, email, email_confirmed_at) VALUES
  (:MOM, 'Mom@Example.com', now()),
  (:DAD, 'dad@example.com', NULL),
  (:FAKE, 'someone@example.com', now());
UPDATE auth.users SET email = 'dev@example.com', email_confirmed_at = now() WHERE id = :DEV;
INSERT INTO public.parent_contacts (team_id, athlete_id, parent_name, parent_email) VALUES
  (:T, :DEV, 'Mom', ' mom@example.com '),
  (:T, :DEV, 'Dad', 'dad@example.com'),
  (:T, :DEV, 'Dev', 'dev@example.com'),
  (:T, :OUT, 'Mom', 'mom@example.com'),
  (:T, :ADA, 'Ada mom', 'ada-mom@example.com');
INSERT INTO public.boat_lineups (team_id, name, boat_class, seats, published_at, practice_date, practice_start_time) VALUES
  (:T, 'Tomorrow 4+', '4+', jsonb_build_array(
     jsonb_build_object('seat_number', 2, 'user_id', :DEV, 'name', 'Dev Rao'),
     jsonb_build_object('seat_number', 3, 'user_id', :BEN, 'name', 'Ben')), now(), team_local_date(:T) + 1, '06:00'),
  (:T, 'Unposted', '1x', jsonb_build_array(jsonb_build_object('seat_number', 1, 'user_id', :DEV, 'name', 'Dev Rao')),
     NULL, team_local_date(:T) + 2, '06:00'),
  (:T, 'Last week', '1x', jsonb_build_array(jsonb_build_object('seat_number', 1, 'user_id', :DEV, 'name', 'Dev Rao')),
     now(), team_local_date(:T) - 7, '06:00');
INSERT INTO public.team_events (team_id, coach_id, title, event_type, date, start_time, location, description, visible_to) VALUES
  (:T, :COACH, 'Erg test', 'erg_testing', team_local_date(:T) + 3, '15:00', 'Boathouse', 'Private coach note', '{"type":"all"}'),
  (:T, :COACH, 'Coaches meeting', 'meeting', team_local_date(:T) + 3, '18:00', NULL, NULL, '{"type":"coaches_only"}'),
  (:T, :COACH, 'Varsity only', 'other', team_local_date(:T) + 4, NULL, NULL, NULL, '{"type":"specific_boat","boat_id":"x"}');
INSERT INTO public.race_lineups (team_id, race_name, race_date, boat_class, seats) VALUES
  (:T, 'Head of the Charles', team_local_date(:T) + 10, '4+', jsonb_build_array(jsonb_build_object('seat_number', 4, 'user_id', :DEV))),
  (:T, 'Other crew', team_local_date(:T) + 10, '2x', jsonb_build_array(jsonb_build_object('seat_number', 1, 'user_id', :BEN)));
INSERT INTO public.regattas (id, name, event_date, location) VALUES
  ('30000000-0000-0000-0000-000000000001', 'Snow Row', team_local_date(:T) + 20, 'Hull, MA');
INSERT INTO public.regatta_attendees (user_id, regatta_id) VALUES (:DEV, '30000000-0000-0000-0000-000000000001'),
  (:BEN, '30000000-0000-0000-0000-000000000001');
SET ROLE authenticated;

-- Codes and linking
SELECT pg_temp.as_user(:ADA);
DO $$ BEGIN
  PERFORM public.parent_invite_code((SELECT id FROM public.parent_contacts WHERE parent_name = 'Ada mom'));
  RAISE EXCEPTION 'FAIL: an athlete made a parent code';
EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'PASS  only a coach can make a parent code';
END $$;
SELECT pg_temp.as_user(:COACH);
CREATE TEMP TABLE codes AS SELECT parent_name, athlete_id, public.parent_invite_code(id)->>'code' AS code
  FROM (SELECT id, parent_name, athlete_id FROM public.parent_contacts WHERE team_id = :T) c;
SELECT pg_temp.expect((SELECT bool_and(code ~ '^[A-HJ-NP-Z2-9]{8}$') AND count(DISTINCT code) = count(*) FROM codes),
  'parent codes are 8 easy-to-read characters, different for each parent');
SELECT pg_temp.expect((SELECT public.parent_invite_code(c.id)->>'code' = k.code FROM public.parent_contacts c
  JOIN codes k ON k.parent_name = c.parent_name AND k.athlete_id = c.athlete_id WHERE c.parent_name = 'Mom' AND c.athlete_id = :DEV),
  'asking again shows the same unused code');
DO $$ BEGIN
  PERFORM 1 FROM public.parent_invites;
  RAISE EXCEPTION 'FAIL: the codes table was readable';
EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'PASS  nobody reads the codes table directly, not even the coach';
END $$;

SELECT pg_temp.as_user(:FAKE);
SELECT pg_temp.expect(public.claim_parent_invite('ZZZZ-ZZZZ') = 'wrong_code', 'a made-up code does nothing');
SELECT pg_temp.expect(public.parent_overview() = '[]'::jsonb, 'and that person sees nothing');
SELECT public.claim_parent_invite('ZZZZZZZ' || n) FROM generate_series(2, 5) n;
SELECT pg_temp.expect(public.claim_parent_invite((SELECT code FROM codes WHERE parent_name = 'Mom' AND athlete_id = :DEV)) = 'too_many_tries',
  'after 5 wrong codes, even a right one is refused for a while');
SELECT pg_temp.as_user(:DEV);
SELECT pg_temp.expect(public.claim_parent_invite((SELECT code FROM codes WHERE parent_name = 'Dev')) = 'own_athlete',
  'an athlete cannot become their own parent');
SELECT pg_temp.as_user(:MOM);
SELECT pg_temp.expect(public.claim_parent_invite((SELECT code FROM codes WHERE parent_name = 'Mom' AND athlete_id = :OUT)) = 'expired',
  'a code for someone no longer on the team does not work');
SELECT pg_temp.expect(public.claim_parent_invite(lower((SELECT code FROM codes WHERE parent_name = 'Mom' AND athlete_id = :DEV))) = 'linked',
  'a parent types the code (any case) and is linked to that athlete');
SELECT pg_temp.expect(public.claim_parent_invite((SELECT code FROM codes WHERE parent_name = 'Mom' AND athlete_id = :DEV)) = 'linked',
  'typing it again is harmless');
SELECT pg_temp.as_user(:DAD);
SELECT pg_temp.expect(public.claim_parent_invite((SELECT code FROM codes WHERE parent_name = 'Mom' AND athlete_id = :DEV)) = 'used',
  'a used code cannot be passed on to someone else');
RESET ROLE;
UPDATE public.parent_invites SET expires_at = now() - interval '1 minute'
  WHERE code = (SELECT code FROM codes WHERE parent_name = 'Dad');
SET ROLE authenticated;
SELECT pg_temp.as_user(:DAD);
SELECT pg_temp.expect(public.claim_parent_invite((SELECT code FROM codes WHERE parent_name = 'Dad')) = 'expired', 'codes expire');
SELECT pg_temp.as_user(:COACH);
SELECT pg_temp.expect(public.parent_invite_code((SELECT id FROM public.parent_contacts WHERE parent_name = 'Dad'))->>'code'
  <> (SELECT code FROM codes WHERE parent_name = 'Dad'), 'an expired code is replaced with a new one');
SELECT pg_temp.as_user(:MOM);

-- What the parent sees
CREATE TEMP TABLE ov AS SELECT public.parent_overview()->0 AS o;
SELECT pg_temp.expect((SELECT o->>'athlete_name' = 'Dev Rao' AND o->>'team_name' = 'Team T' FROM ov), 'the parent sees their athlete and team');
SELECT pg_temp.expect((SELECT jsonb_array_length(o->'practices') = 2 FROM ov),
  'practices: only posted ones the athlete is in, today on, none from last week');
SELECT pg_temp.expect((SELECT o->'practices'->1 @> '{"boat":"Tomorrow 4+","seat":2,"start_time":"06:00:00"}' FROM ov),
  'each practice shows the boat, seat and start time');
SELECT pg_temp.expect((SELECT position('Ben' IN o::text) = 0 FROM ov), 'no other athlete''s name appears anywhere');
SELECT pg_temp.expect((SELECT jsonb_array_length(o->'events') = 1 AND o->'events'->0->>'title' = 'Erg test'
  AND NOT (o->'events'->0 ? 'description') FROM ov), 'only team-wide events, without the coach''s notes');
SELECT pg_temp.expect((SELECT o->'races' = jsonb_build_array(jsonb_build_object('name', 'Head of the Charles',
  'date', team_local_date(:T) + 10, 'boat_class', '4+', 'seat', 4)) FROM ov), 'only the athlete''s own race lineups');
SELECT pg_temp.expect((SELECT o->'regattas'->0->>'name' = 'Snow Row' FROM ov), 'regattas the athlete is going to');

-- Strictly read-only
SELECT pg_temp.expect((SELECT count(*) = 0 FROM public.boat_lineups), 'a parent cannot read the lineups table');
SELECT pg_temp.expect((SELECT count(*) = 0 FROM public.parent_contacts), 'a parent cannot read the contact list');
DO $$ BEGIN
  INSERT INTO public.parent_links (parent_user_id, contact_id, athlete_id, team_id)
    SELECT '00000000-0000-0000-0000-0000000000d1', id, athlete_id, team_id FROM public.parent_links;
  RAISE EXCEPTION 'FAIL: a parent wrote a link';
EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'PASS  a parent cannot add links';
END $$;
SELECT pg_temp.expect(public.request_seat_swap('20000000-0000-0000-0000-000000000001', NULL) = 'not_in_lineup', 'a parent cannot act for the athlete');

-- Other people, and leaving
RESET ROLE;
SELECT id AS mom_link FROM public.parent_links \gset
SET ROLE authenticated;
SELECT pg_temp.as_user(:FAKE);
SELECT public.leave_parent_access(:'mom_link');
SELECT pg_temp.as_user(:MOM);
SELECT pg_temp.expect(jsonb_array_length(public.parent_overview()) = 1, 'someone else cannot remove a parent''s access');
SELECT pg_temp.as_user(:COACH);
SELECT pg_temp.expect((SELECT count(*) = 1 FROM public.parent_links), 'the coach can see who has parent access');

-- Access ends
SELECT pg_temp.as_user(:MOM);
SELECT public.leave_parent_access(:'mom_link');
SELECT pg_temp.expect(public.parent_overview() = '[]'::jsonb, 'a parent can remove their own access');
SELECT pg_temp.expect(public.claim_parent_invite((SELECT code FROM codes WHERE parent_name = 'Mom' AND athlete_id = :DEV)) = 'used',
  'after leaving, the old code does not work again');
SELECT pg_temp.as_user(:COACH);
SELECT public.parent_invite_code(id)->>'code' AS new_code FROM public.parent_contacts
  WHERE parent_name = 'Mom' AND athlete_id = :DEV \gset
SELECT pg_temp.as_user(:MOM);
SELECT pg_temp.expect(public.claim_parent_invite(:'new_code') = 'linked', 'a new code from the coach links them again');
RESET ROLE;
DELETE FROM public.team_members WHERE user_id = :DEV;
SET ROLE authenticated;
SELECT pg_temp.as_user(:MOM);
SELECT pg_temp.expect(public.parent_overview() = '[]'::jsonb, 'when the athlete leaves the team, the parent sees nothing');
RESET ROLE;
INSERT INTO public.team_members (team_id, user_id) VALUES (:T, :DEV);
SET ROLE authenticated;
SELECT pg_temp.as_user(:COACH);
DELETE FROM public.parent_contacts WHERE parent_name = 'Mom' AND athlete_id = :DEV;
SELECT pg_temp.as_user(:MOM);
SELECT pg_temp.expect(public.parent_overview() = '[]'::jsonb, 'when the coach removes the parent, access ends');
\echo 'Database checks for the parent view passed'
