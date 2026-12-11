/**
 * Delivery gate for the scheduled coach alerts (no-show alert, weekly coach
 * summary). Deno only.
 *
 * Nothing goes out unless the project secret COACH_ALERTS_ENABLED is exactly
 * "true". Until then every run is a dry run: it works out who would be told
 * what, logs it and returns it, and writes nothing to the database.
 */
import { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2";

export function coachAlertsEnabled(): boolean {
  return (Deno.env.get("COACH_ALERTS_ENABLED") ?? "").trim() === "true";
}

/** Head coach plus staff coaches of a team. */
export async function teamCoachIds(supabase: SupabaseClient, teamId: string, headCoachId?: string | null): Promise<string[]> {
  const ids = new Set<string>();
  if (headCoachId) ids.add(headCoachId);
  const { data } = await supabase.from("team_coaches").select("user_id").eq("team_id", teamId);
  for (const r of data ?? []) if (r.user_id) ids.add(r.user_id);
  return [...ids];
}

/**
 * Claims the (team, date, kind) slot so an alert goes out once even if the
 * job runs again. Returns false when it was already claimed.
 */
export async function claimAlert(
  supabase: SupabaseClient, teamId: string, alertDate: string, kind: string, recipients: number,
): Promise<boolean> {
  const { error } = await supabase
    .from("coach_alert_log")
    .insert({ team_id: teamId, alert_date: alertDate, kind, recipients });
  if (!error) return true;
  if (error.code === "23505") return false; // unique violation: already sent
  throw error;
}

export async function alreadySent(supabase: SupabaseClient, teamId: string, alertDate: string, kind: string): Promise<boolean> {
  const { data } = await supabase
    .from("coach_alert_log")
    .select("id")
    .eq("team_id", teamId).eq("alert_date", alertDate).eq("kind", kind)
    .maybeSingle();
  return !!data;
}

/** Hands one alert to send-notification (in-app row + push). */
export async function sendToCoaches(
  coachIds: string[], payload: { title: string; body: string; type: string; data: Record<string, unknown> },
): Promise<void> {
  const url = `${Deno.env.get("SUPABASE_URL")}/functions/v1/send-notification`;
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  const res = await fetch(url, {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ user_ids: coachIds, ...payload }),
  });
  if (!res.ok) throw new Error(`send-notification ${res.status}: ${await res.text()}`);
}
