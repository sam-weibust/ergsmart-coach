-- PR shout-outs.
--
-- When an athlete logs a 2k or 6k that beats their own best, a short
-- shout-out goes on each of their teams' message boards, posted in their
-- name. Only the time is shared, and only when it beats an earlier score of
-- the same test; a first score is not a "best". Athletes can turn this off
-- in Settings (profiles.share_pr_shoutouts).
-- The board post itself sends no notification or email: those are only sent
-- by the app when someone writes a post.

ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS share_pr_shoutouts boolean NOT NULL DEFAULT true;
-- The board allows a new kind of post.
ALTER TABLE public.team_board_posts DROP CONSTRAINT IF EXISTS team_board_posts_category_check;
ALTER TABLE public.team_board_posts ADD CONSTRAINT team_board_posts_category_check
  CHECK (category = ANY (ARRAY['announcement', 'lineup', 'general', 'shout_out']));

COMMENT ON COLUMN public.profiles.share_pr_shoutouts IS 'Post a shout-out on the team board when this athlete logs a new 2k or 6k best.';

-- 6:41.2 style, from whole seconds.
CREATE OR REPLACE FUNCTION public.erg_time_label(_seconds numeric)
RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE WHEN _seconds IS NULL OR _seconds <= 0 THEN NULL ELSE
    (floor(_seconds / 60))::int::text || ':' ||
    lpad(to_char(_seconds - floor(_seconds / 60) * 60, 'FM00.0'), 4, '0') END
$$;

CREATE OR REPLACE FUNCTION public.erg_scores_pr_shoutout()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _prev numeric;
  _name text;
BEGIN
  -- Only a recent piece: an import of old scores should not flood the board.
  IF NEW.user_id IS NULL OR NEW.test_type NOT IN ('2k', '6k') OR coalesce(NEW.time_seconds, 0) <= 0
     OR NEW.recorded_at < current_date - 3 THEN
    RETURN NEW;
  END IF;
  IF NOT coalesce((SELECT share_pr_shoutouts FROM profiles WHERE id = NEW.user_id), false) THEN
    RETURN NEW;
  END IF;
  SELECT min(time_seconds) INTO _prev FROM erg_scores
   WHERE user_id = NEW.user_id AND test_type = NEW.test_type AND id <> NEW.id AND time_seconds > 0;
  IF _prev IS NULL OR NEW.time_seconds >= _prev THEN
    RETURN NEW;
  END IF;
  SELECT coalesce(nullif(btrim(full_name), ''), nullif(btrim(username), ''), 'A teammate') INTO _name
    FROM profiles WHERE id = NEW.user_id;

  INSERT INTO team_board_posts (team_id, author_id, category, content)
  SELECT DISTINCT m.team_id, NEW.user_id, 'shout_out',
         format('New %s best for %s: %s, down from %s.', NEW.test_type, coalesce(_name, 'A teammate'),
                erg_time_label(NEW.time_seconds), erg_time_label(_prev))
    FROM team_members m
   WHERE m.user_id = NEW.user_id;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS erg_scores_pr_shoutout ON public.erg_scores;
CREATE TRIGGER erg_scores_pr_shoutout
  AFTER INSERT ON public.erg_scores
  FOR EACH ROW EXECUTE FUNCTION public.erg_scores_pr_shoutout();

REVOKE ALL ON FUNCTION public.erg_scores_pr_shoutout() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.erg_time_label(numeric) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.erg_time_label(numeric) TO authenticated;
