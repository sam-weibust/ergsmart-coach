-- In-app notifications: stop users writing arbitrary notifications to others.
--
-- The old INSERT policy let any signed-in user insert a notification, with
-- any title and body, for any friend or anyone they had sent a friend
-- request to. That allowed fake "from your coach" messages. Clients now call
-- notify_user(), which only sends the few kinds the app uses, only when the
-- relationship behind them is real, and writes the text itself.
-- Server code (service role) is unaffected.

DROP POLICY IF EXISTS "Authenticated users can insert notifications" ON public.notifications;
DROP POLICY IF EXISTS "Users can insert their own notifications" ON public.notifications;
CREATE POLICY "Users can insert their own notifications"
  ON public.notifications FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE OR REPLACE FUNCTION public.notify_user(_to uuid, _kind text, _team_id uuid DEFAULT NULL)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  me uuid := auth.uid();
  my_name text;
  title text;
  body text;
  allowed boolean := false;
  school text;
BEGIN
  IF me IS NULL OR _to IS NULL OR _to = me THEN
    RETURN false;
  END IF;

  SELECT coalesce(nullif(trim(full_name), ''), nullif(trim(username), ''), 'Someone')
    INTO my_name FROM profiles WHERE id = me;
  my_name := coalesce(my_name, 'Someone');

  CASE _kind
    WHEN 'friend_request' THEN
      allowed := EXISTS (SELECT 1 FROM friendships
        WHERE user_id = me AND friend_id = _to AND status = 'pending');
      title := 'New Friend Request';
      body := my_name || ' sent you a friend request.';
    WHEN 'friend_accepted' THEN
      allowed := EXISTS (SELECT 1 FROM friendships
        WHERE user_id = _to AND friend_id = me AND status = 'accepted');
      title := 'Friend Request Accepted';
      body := my_name || ' accepted your friend request.';
    WHEN 'workout_share' THEN
      allowed := EXISTS (SELECT 1 FROM workout_shares
        WHERE shared_by = me AND shared_with = _to AND created_at > now() - interval '10 minutes');
      title := 'Workout Shared';
      body := my_name || ' shared a workout with you.';
    WHEN 'practice_results' THEN
      allowed := _team_id IS NOT NULL
        AND is_team_member(_to, _team_id)
        AND (
          is_team_coach(me, _team_id)
          OR (is_team_member(me, _team_id) AND EXISTS (
            SELECT 1 FROM profiles WHERE id = me AND (role = 'coxswain' OR is_coxswain IS TRUE)))
        );
      title := 'Practice results logged';
      body := my_name || ' logged your practice results. Tap to view your splits.';
    WHEN 'coach_follow' THEN
      IF to_regclass('public.coach_followed_athletes') IS NOT NULL THEN
        EXECUTE 'SELECT EXISTS (SELECT 1 FROM public.coach_followed_athletes WHERE coach_id = $1 AND athlete_user_id = $2)'
          INTO allowed USING me, _to;
      END IF;
      IF to_regclass('public.coach_profiles') IS NOT NULL THEN
        EXECUTE 'SELECT school_name FROM public.coach_profiles WHERE coach_id = $1' INTO school USING me;
      END IF;
      title := 'A coach viewed your recruiting profile';
      body := 'A coach from ' || coalesce(nullif(trim(school), ''), 'a program') || ' is now following your recruiting profile.';
    ELSE
      RETURN false;
  END CASE;

  IF NOT allowed THEN
    RETURN false;
  END IF;

  -- One of each kind per sender and recipient a minute, so a button can't be used to spam.
  IF EXISTS (SELECT 1 FROM notifications
    WHERE user_id = _to AND type = _kind AND data->>'from' = me::text
      AND created_at > now() - interval '1 minute') THEN
    RETURN false;
  END IF;

  INSERT INTO notifications (user_id, type, title, body, data, read)
  VALUES (_to, _kind, title, body,
    jsonb_strip_nulls(jsonb_build_object('from', me, 'team_id', _team_id)), false);
  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.notify_user(uuid, text, uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.notify_user(uuid, text, uuid) TO authenticated;
