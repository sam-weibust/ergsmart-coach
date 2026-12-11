-- Friend search was callable by anyone (even signed out), trusted the
-- caller-supplied current_user_id, and returned the email of whoever matched a
-- username. Now: signed-in users only, the caller comes from auth.uid(), and
-- an email is only returned when the searcher already typed that exact email.
CREATE OR REPLACE FUNCTION public.search_users_for_friend_request(search_term text, current_user_id uuid)
RETURNS TABLE (id uuid, username text, email text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  caller uuid := auth.uid();
BEGIN
  -- current_user_id is kept so existing clients still work, but it is ignored.
  IF caller IS NULL THEN
    RETURN;
  END IF;

  RETURN QUERY
  SELECT
    p.id,
    p.username,
    CASE WHEN LOWER(p.email) = LOWER(search_term) THEN p.email ELSE NULL END
  FROM profiles p
  WHERE p.id <> caller
    AND (
      LOWER(p.email) = LOWER(search_term)
      OR LOWER(p.username) = LOWER(search_term)
    )
  LIMIT 1;
END;
$$;

REVOKE ALL ON FUNCTION public.search_users_for_friend_request(text, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.search_users_for_friend_request(text, uuid) TO authenticated;
