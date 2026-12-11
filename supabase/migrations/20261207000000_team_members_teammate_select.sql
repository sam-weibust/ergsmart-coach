-- Let athletes see their teammates.
--
-- team_members SELECT previously allowed only (user_id = auth.uid()) or a team
-- coach. Athletes therefore saw a one-person roster, and the existing
-- "Team members can view teammate profiles" policy on profiles (which joins
-- team_members) could never match a teammate either, so names rendered blank
-- on the board, roster and leaderboard.
--
-- is_team_member() is SECURITY DEFINER, so this does not recurse through
-- team_members RLS. Verified in a rolled-back transaction against the live
-- project: an athlete on the 9-person test team sees 9 members and 9 profiles,
-- and 0 rows from other teams.
--
-- NOT APPLIED by the team-focus-rework branch. Apply on merge/deploy.

drop policy if exists "Team members can view teammates" on public.team_members;

create policy "Team members can view teammates"
  on public.team_members
  for select
  to authenticated
  using (public.is_team_member(auth.uid(), team_id));
