-- Go or no-go conditions: who can see and change the limits and water temps.
\set ON_ERROR_STOP on
CREATE FUNCTION pg_temp.as_user(u uuid) RETURNS void LANGUAGE sql AS
  $$ SELECT set_config('request.jwt.claim.sub', u::text, false); $$;
CREATE FUNCTION pg_temp.expect(cond boolean, what text) RETURNS void LANGUAGE plpgsql AS
  $$ BEGIN IF cond IS NOT TRUE THEN RAISE EXCEPTION 'FAIL: %', what; END IF; RAISE NOTICE 'PASS  %', what; END $$;
\set T '''10000000-0000-0000-0000-000000000001'''
\set COACH '''00000000-0000-0000-0000-00000000000c'''
\set ADA '''00000000-0000-0000-0000-0000000000a1'''
\set OUT '''00000000-0000-0000-0000-00000000000b'''
SET ROLE authenticated;

SELECT pg_temp.as_user(:ADA);
DO $$ BEGIN
  INSERT INTO public.team_conditions (team_id, max_wind_mph) VALUES ('10000000-0000-0000-0000-000000000001', 40);
  RAISE EXCEPTION 'FAIL: an athlete set the wind limit';
EXCEPTION WHEN insufficient_privilege OR check_violation THEN RAISE NOTICE 'PASS  athletes cannot set the limits';
END $$;

SELECT pg_temp.as_user(:COACH);
INSERT INTO public.team_conditions (team_id, place_name, latitude, longitude)
  VALUES (:T, 'Marblehead, Massachusetts, United States', 42.5001, -70.8578);
SELECT pg_temp.expect((SELECT max_wind_mph = 15 AND max_gust_mph = 25 AND stop_for_lightning AND min_water_temp_f IS NULL
  FROM public.team_conditions), 'new settings start at 15 mph wind, 25 mph gusts, lightning on, no water minimum');
DO $$ BEGIN
  UPDATE public.team_conditions SET max_wind_mph = 0;
  RAISE EXCEPTION 'FAIL: a zero wind limit was saved';
EXCEPTION WHEN check_violation THEN RAISE NOTICE 'PASS  limits must be sensible numbers';
END $$;
DO $$ BEGIN
  UPDATE public.team_conditions SET latitude = NULL;
  RAISE EXCEPTION 'FAIL: half a location was saved';
EXCEPTION WHEN check_violation THEN RAISE NOTICE 'PASS  a location needs both latitude and longitude';
END $$;
INSERT INTO public.team_water_temps (team_id, date, temp_f) VALUES (:T, '2026-12-11', 44);
SELECT pg_temp.expect((SELECT recorded_by = :COACH FROM public.team_water_temps), 'the water temperature records who logged it');

SELECT pg_temp.as_user(:ADA);
SELECT pg_temp.expect((SELECT count(*) = 1 FROM public.team_conditions) AND (SELECT count(*) = 1 FROM public.team_water_temps),
  'athletes on the team can see the limits and water temperature');
UPDATE public.team_conditions SET max_wind_mph = 40;
SELECT pg_temp.expect((SELECT max_wind_mph = 15 FROM public.team_conditions), 'athletes cannot change the limits');
DO $$ BEGIN
  INSERT INTO public.team_water_temps (team_id, date, temp_f) VALUES ('10000000-0000-0000-0000-000000000001', '2026-12-12', 70);
  RAISE EXCEPTION 'FAIL: an athlete logged a water temperature';
EXCEPTION WHEN insufficient_privilege OR check_violation THEN RAISE NOTICE 'PASS  athletes cannot log water temperature';
END $$;

SELECT pg_temp.as_user(:OUT);
SELECT pg_temp.expect((SELECT count(*) = 0 FROM public.team_conditions), 'people off the team cannot see the boathouse location');

SELECT pg_temp.as_user(:COACH);
DO $$ BEGIN
  INSERT INTO public.team_water_temps (team_id, date, temp_f, recorded_by)
    VALUES ('10000000-0000-0000-0000-000000000001', '2026-12-13', 50, '00000000-0000-0000-0000-0000000000a1');
  RAISE EXCEPTION 'FAIL: a coach logged a temperature in someone else''s name';
EXCEPTION WHEN insufficient_privilege OR check_violation THEN RAISE NOTICE 'PASS  a temperature is logged in the coach''s own name';
END $$;
DO $$ BEGIN
  INSERT INTO public.team_water_temps (team_id, date, temp_f) VALUES ('10000000-0000-0000-0000-000000000001', '2026-12-11', 45);
  RAISE EXCEPTION 'FAIL: two water temperatures for one day';
EXCEPTION WHEN unique_violation THEN RAISE NOTICE 'PASS  one water temperature per day';
END $$;
\echo 'Database checks for go or no-go conditions passed'
