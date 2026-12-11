-- Team polls.
--
-- A coach or captain asks the team a quick question with two to six answers
-- ("Saturday 7 or 8 AM?"). Everyone on the team can see the poll and the
-- votes, so the coach can see who hasn't answered. Votes go through
-- vote_in_poll, which checks the voter is on the team and the poll is open.

CREATE TABLE IF NOT EXISTS public.team_polls (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  team_id uuid NOT NULL REFERENCES public.teams(id) ON DELETE CASCADE,
  author_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  question text NOT NULL CHECK (char_length(btrim(question)) BETWEEN 1 AND 200),
  options jsonb NOT NULL CHECK (
    jsonb_typeof(options) = 'array' AND jsonb_array_length(options) BETWEEN 2 AND 6),
  closes_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS team_polls_team_created ON public.team_polls (team_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.team_poll_votes (
  poll_id uuid NOT NULL REFERENCES public.team_polls(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  choice int NOT NULL CHECK (choice >= 0),
  voted_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (poll_id, user_id)
);

ALTER TABLE public.team_polls ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.team_poll_votes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.team_polls FROM anon;
REVOKE ALL ON public.team_poll_votes FROM anon;
-- Votes are written only through vote_in_poll.
REVOKE INSERT, UPDATE, DELETE ON public.team_poll_votes FROM authenticated;

-- Every option is a short, non-empty piece of text.
CREATE OR REPLACE FUNCTION public.poll_options_ok(_options jsonb)
RETURNS boolean LANGUAGE sql IMMUTABLE AS $$
  SELECT jsonb_typeof(_options) = 'array'
     AND jsonb_array_length(_options) BETWEEN 2 AND 6
     AND NOT EXISTS (SELECT 1 FROM jsonb_array_elements(_options) o
                      WHERE jsonb_typeof(o) <> 'string' OR char_length(btrim(o #>> '{}')) NOT BETWEEN 1 AND 80)
$$;

DROP POLICY IF EXISTS "Team sees its polls" ON public.team_polls;
CREATE POLICY "Team sees its polls" ON public.team_polls FOR SELECT TO authenticated
  USING (is_team_member(auth.uid(), team_id) OR is_team_coach(auth.uid(), team_id));
DROP POLICY IF EXISTS "Coaches and captains ask polls" ON public.team_polls;
CREATE POLICY "Coaches and captains ask polls" ON public.team_polls FOR INSERT TO authenticated
  WITH CHECK (author_id = auth.uid() AND can_run_checkin(auth.uid(), team_id) AND poll_options_ok(options));
DROP POLICY IF EXISTS "Author or coach closes a poll" ON public.team_polls;
CREATE POLICY "Author or coach closes a poll" ON public.team_polls FOR UPDATE TO authenticated
  USING (author_id = auth.uid() OR is_team_coach(auth.uid(), team_id))
  WITH CHECK ((author_id = auth.uid() OR is_team_coach(auth.uid(), team_id)) AND poll_options_ok(options));
DROP POLICY IF EXISTS "Author or coach deletes a poll" ON public.team_polls;
CREATE POLICY "Author or coach deletes a poll" ON public.team_polls FOR DELETE TO authenticated
  USING (author_id = auth.uid() OR is_team_coach(auth.uid(), team_id));

DROP POLICY IF EXISTS "Team sees poll votes" ON public.team_poll_votes;
CREATE POLICY "Team sees poll votes" ON public.team_poll_votes FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM team_polls p WHERE p.id = poll_id
                   AND (is_team_member(auth.uid(), p.team_id) OR is_team_coach(auth.uid(), p.team_id))));

-- Vote, or change your vote. Returns voted, closed, bad_choice or not_on_team.
CREATE OR REPLACE FUNCTION public.vote_in_poll(_poll_id uuid, _choice int)
RETURNS text
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _p team_polls%ROWTYPE;
BEGIN
  SELECT * INTO _p FROM team_polls WHERE id = _poll_id;
  IF NOT FOUND OR auth.uid() IS NULL
     OR NOT (is_team_member(auth.uid(), _p.team_id) OR is_team_coach(auth.uid(), _p.team_id)) THEN
    RETURN 'not_on_team';
  END IF;
  IF _p.closes_at IS NOT NULL AND _p.closes_at <= now() THEN
    RETURN 'closed';
  END IF;
  IF _choice IS NULL OR _choice < 0 OR _choice >= jsonb_array_length(_p.options) THEN
    RETURN 'bad_choice';
  END IF;
  INSERT INTO team_poll_votes (poll_id, user_id, choice) VALUES (_poll_id, auth.uid(), _choice)
  ON CONFLICT (poll_id, user_id) DO UPDATE SET choice = EXCLUDED.choice, voted_at = now();
  RETURN 'voted';
END;
$$;

REVOKE ALL ON FUNCTION public.poll_options_ok(jsonb) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.vote_in_poll(uuid, int) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.poll_options_ok(jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.vote_in_poll(uuid, int) TO authenticated;
