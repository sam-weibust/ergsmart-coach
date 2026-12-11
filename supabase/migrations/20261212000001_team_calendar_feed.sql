-- Team calendar subscription (feature/coach-tools). Not applied by this PR.
--
-- One secret token per team. The team-calendar-feed function serves the
-- team's practices and events as an .ics feed to whoever holds the token.
CREATE TABLE IF NOT EXISTS public.team_calendar_feeds (
  team_id uuid PRIMARY KEY REFERENCES public.teams(id) ON DELETE CASCADE,
  token text NOT NULL UNIQUE
    DEFAULT replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '')
    CHECK (token ~ '^[0-9a-f]{64}$'),
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  rotated_at timestamptz
);

ALTER TABLE public.team_calendar_feeds ENABLE ROW LEVEL SECURITY;

-- Athletes and coaches on the team can see the link, to subscribe and to
-- pass it to their parents.
DROP POLICY IF EXISTS "Team can read its calendar feed" ON public.team_calendar_feeds;
CREATE POLICY "Team can read its calendar feed"
  ON public.team_calendar_feeds FOR SELECT TO authenticated
  USING (public.is_team_member(auth.uid(), team_id) OR public.is_team_coach(auth.uid(), team_id));

-- Only coaches create the feed or replace its token.
DROP POLICY IF EXISTS "Coaches create the calendar feed" ON public.team_calendar_feeds;
CREATE POLICY "Coaches create the calendar feed"
  ON public.team_calendar_feeds FOR INSERT TO authenticated
  WITH CHECK (public.is_team_coach(auth.uid(), team_id));

DROP POLICY IF EXISTS "Coaches replace the calendar token" ON public.team_calendar_feeds;
CREATE POLICY "Coaches replace the calendar token"
  ON public.team_calendar_feeds FOR UPDATE TO authenticated
  USING (public.is_team_coach(auth.uid(), team_id))
  WITH CHECK (public.is_team_coach(auth.uid(), team_id));
