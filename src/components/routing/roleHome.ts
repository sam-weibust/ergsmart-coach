import { supabase } from "@/integrations/supabase/client";

/**
 * True when the user should get the coach app: their profile says coach /
 * head_coach, or they actually coach a team (own it via teams.coach_id or are
 * on team_coaches). The second check matters because profiles.user_type is
 * not kept in sync: a team owner whose profile still says "rower" would
 * otherwise land in the athlete app and hit the join-code gate.
 */
export async function isCoachUser(userId: string, profile?: any): Promise<boolean> {
  const role = profile?.user_type || profile?.role;
  if (role === "coach" || role === "head_coach") return true;
  try {
    const [{ count: owned }, { count: staff }] = await Promise.all([
      supabase.from("teams").select("id", { count: "exact", head: true }).eq("coach_id", userId),
      (supabase as any).from("team_coaches").select("id", { count: "exact", head: true }).eq("user_id", userId),
    ]);
    return (owned ?? 0) > 0 || (staff ?? 0) > 0;
  } catch {
    return false;
  }
}

/**
 * Role-based home path for a signed-in user.
 * Coaches land on the coach Today view; everyone else on /dashboard.
 */
export async function getRoleHomePath(userId: string): Promise<string> {
  try {
    const { data: p } = await supabase.from("profiles").select("user_type, role").eq("id", userId).maybeSingle();
    if (await isCoachUser(userId, p)) return "/teams/today";
  } catch {}
  return "/dashboard";
}
