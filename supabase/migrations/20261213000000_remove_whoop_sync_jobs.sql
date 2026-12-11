-- Whoop was dropped from CrewSync, but the two daily sync jobs from
-- 20260502000000_workout_plan_auto_sync.sql still call daily-whoop-sync
-- every day. Remove them. Safe to run more than once, and safe where the
-- jobs were never created.
DO $$
DECLARE
  j text;
BEGIN
  IF to_regnamespace('cron') IS NULL THEN
    RETURN;
  END IF;
  FOREACH j IN ARRAY ARRAY['daily-whoop-sync-12utc', 'daily-whoop-sync-13utc'] LOOP
    IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = j) THEN
      PERFORM cron.unschedule(j);
    END IF;
  END LOOP;
END
$$;
