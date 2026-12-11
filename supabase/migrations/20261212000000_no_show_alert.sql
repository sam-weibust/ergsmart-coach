-- No-show alert (feature/coach-tools).
--
-- Not applied to the live project by this PR. Nothing here sends anything:
-- the practice-no-show-alert function only sends when the COACH_ALERTS_ENABLED
-- secret is "true", and no cron job is scheduled here (see the PR for the
-- one-line cron.schedule to run when the feature is turned on).

-- Practice times are wall-clock times; this says which wall clock.
ALTER TABLE public.teams
  ADD COLUMN IF NOT EXISTS time_zone text NOT NULL DEFAULT 'America/New_York';

-- One row per alert actually sent, so a scheduled alert goes out once per
-- team per day even when the job runs every few minutes.
CREATE TABLE IF NOT EXISTS public.coach_alert_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  team_id uuid NOT NULL REFERENCES public.teams(id) ON DELETE CASCADE,
  alert_date date NOT NULL,
  kind text NOT NULL CHECK (kind IN ('no_show', 'weekly_summary')),
  recipients integer NOT NULL DEFAULT 0,
  sent_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (team_id, alert_date, kind)
);

-- Written only by edge functions with the service role. Coaches may read
-- their own team's log.
ALTER TABLE public.coach_alert_log ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Coaches read their team's alert log" ON public.coach_alert_log;
CREATE POLICY "Coaches read their team's alert log"
  ON public.coach_alert_log FOR SELECT TO authenticated
  USING (public.is_team_coach(auth.uid(), team_id));

-- Coaches can turn either alert off in notification settings.
ALTER TABLE public.notification_preferences
  ADD COLUMN IF NOT EXISTS practice_no_show boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS coach_weekly_summary boolean NOT NULL DEFAULT true;
