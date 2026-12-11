-- What must be true on the real schema once every migration is in.
DO $$
DECLARE f text; t text;
BEGIN
  FOREACH f IN ARRAY ARRAY['notify_user','boathouse_code','boathouse_check_in','boathouse_undo','check_in_with_code','team_local_date',
    'request_seat_swap','fill_seat_swap','cancel_seat_swap','lineup_seat_of','parent_invite_code','claim_parent_invite',
    'parent_overview','leave_parent_access','search_users_for_friend_request',
    'team_makeups','finish_makeup','excuse_makeup','is_team_captain','can_run_checkin','captain_mark_attendance',
    'set_board_post_pinned','vote_in_poll','save_race_plan','race_lineup_seat'] LOOP
    IF to_regproc('public.'||f) IS NULL THEN RAISE EXCEPTION 'missing function %', f; END IF;
    IF has_function_privilege('anon', to_regproc('public.'||f), 'execute') THEN
      RAISE EXCEPTION 'signed-out visitors can call %', f; END IF;
  END LOOP;
  FOREACH t IN ARRAY ARRAY['team_conditions','team_water_temps','seat_swap_requests','parent_links','parent_invites',
    'makeup_workouts','team_captains','team_polls','team_poll_votes','race_plans'] LOOP
    IF to_regclass('public.'||t) IS NULL THEN RAISE EXCEPTION 'missing table %', t; END IF;
    IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid = to_regclass('public.'||t)) THEN
      RAISE EXCEPTION 'row security is off on %', t; END IF;
  END LOOP;
  IF has_table_privilege('anon', 'public.parent_invites', 'select') OR has_table_privilege('authenticated', 'public.parent_invites', 'select') THEN
    RAISE EXCEPTION 'invite codes can be read directly'; END IF;
  IF EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'notifications' AND cmd = 'INSERT'
             AND policyname <> 'Users can insert their own notifications') THEN
    RAISE EXCEPTION 'people can still write notifications for others directly'; END IF;
  IF has_function_privilege('authenticated', 'public.team_workout_on(uuid,date)', 'execute') THEN
    RAISE EXCEPTION 'people can call team_workout_on for any team'; END IF;
  IF has_function_privilege('authenticated', 'public.erg_scores_pr_shoutout()', 'execute') THEN
    RAISE EXCEPTION 'people can call the shout-out trigger function'; END IF;
  IF has_table_privilege('authenticated', 'public.makeup_workouts', 'select') OR has_table_privilege('authenticated', 'public.team_poll_votes', 'insert')
     OR has_table_privilege('authenticated', 'public.race_plans', 'insert') THEN
    RAISE EXCEPTION 'make-ups, votes or race plans can be written directly'; END IF;
  RAISE NOTICE 'Replica checks passed';
END $$;
