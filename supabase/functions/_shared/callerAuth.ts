import { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2";

/**
 * Who is calling this edge function?
 *
 * These functions run with verify_jwt = false (see supabase/config.toml), so
 * the gateway lets every request through. Each function that does something on
 * someone's behalf must identify the caller itself, with this helper.
 *
 * - "service": the request carries the service role key (cron jobs, other
 *   edge functions). Trusted for everything.
 * - "user": a signed-in user, resolved from their access token.
 * - null: anonymous or an invalid token. Reject.
 */
export type Caller = { kind: "service" } | { kind: "user"; id: string };

export async function getCaller(
  req: Request,
  serviceClient: SupabaseClient,
): Promise<Caller | null> {
  const header = req.headers.get("Authorization") ?? req.headers.get("authorization") ?? "";
  const token = header.replace(/^Bearer\s+/i, "").trim();
  if (!token) return null;

  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  if (serviceKey && token === serviceKey) return { kind: "service" };

  try {
    const { data, error } = await serviceClient.auth.getUser(token);
    if (error || !data?.user) return null;
    return { kind: "user", id: data.user.id };
  } catch {
    return null;
  }
}

/** Team ids the user belongs to, as an athlete, head coach or staff coach. */
export async function getUserTeamIds(
  serviceClient: SupabaseClient,
  userId: string,
): Promise<string[]> {
  const [members, headCoach, staff] = await Promise.all([
    serviceClient.from("team_members").select("team_id").eq("user_id", userId),
    serviceClient.from("teams").select("id").eq("coach_id", userId),
    serviceClient.from("team_coaches").select("team_id").eq("user_id", userId),
  ]);
  const ids = new Set<string>();
  for (const r of members.data ?? []) ids.add(r.team_id);
  for (const r of headCoach.data ?? []) ids.add(r.id);
  for (const r of staff.data ?? []) ids.add(r.team_id);
  return [...ids];
}

/** Everyone on any of these teams: athletes, head coaches and staff coaches. */
export async function getTeamPeople(
  serviceClient: SupabaseClient,
  teamIds: string[],
): Promise<Set<string>> {
  const people = new Set<string>();
  if (teamIds.length === 0) return people;
  const [members, teams, staff] = await Promise.all([
    serviceClient.from("team_members").select("user_id").in("team_id", teamIds),
    serviceClient.from("teams").select("coach_id").in("id", teamIds),
    serviceClient.from("team_coaches").select("user_id").in("team_id", teamIds),
  ]);
  for (const r of members.data ?? []) if (r.user_id) people.add(r.user_id);
  for (const r of teams.data ?? []) if (r.coach_id) people.add(r.coach_id);
  for (const r of staff.data ?? []) if (r.user_id) people.add(r.user_id);
  return people;
}

/** True when the user coaches the team (head coach or staff coach). */
export async function isTeamCoach(
  serviceClient: SupabaseClient,
  userId: string,
  teamId: string,
): Promise<boolean> {
  const { data } = await serviceClient.rpc("is_team_coach", { _user_id: userId, _team_id: teamId });
  return data === true;
}

/**
 * The people this user may notify directly: themselves plus everyone who shares
 * a team with them. A coach can reach their athletes; an athlete can reach
 * their coaches and teammates; nobody can reach a stranger.
 */
export async function getReachableUserIds(
  serviceClient: SupabaseClient,
  userId: string,
): Promise<Set<string>> {
  const teamIds = await getUserTeamIds(serviceClient, userId);
  const people = await getTeamPeople(serviceClient, teamIds);
  people.add(userId);
  return people;
}

/** Escape text before it goes into an HTML email. */
export function escapeHtml(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Scheduled jobs (pg_cron via pg_net) send an `x-cron-secret` header read
 * from Vault. It must match the CRON_SECRET function secret. Returns false
 * when CRON_SECRET isn't set, so an unconfigured secret never opens a door.
 */
export function isCronCall(req: Request): boolean {
  const expected = Deno.env.get("CRON_SECRET") ?? "";
  const got = req.headers.get("x-cron-secret") ?? "";
  return expected.length >= 16 && got === expected;
}

/** HMAC-SHA256 hex, for signed links such as unsubscribe URLs. */
export async function hmacHex(secret: string, message: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(message));
  return Array.from(new Uint8Array(sig)).map((b) => b.toString(16).padStart(2, "0")).join("");
}
