import { supabase } from "@/integrations/supabase/client";

/** The in-app notifications a user may send to someone else. */
export type NotifyKind = "friend_request" | "friend_accepted" | "workout_share" | "practice_results" | "coach_follow";

/**
 * Sends an in-app notification through the notify_user database function,
 * which checks the relationship behind it and writes the text itself.
 * Never throws: a notification that can't be sent shouldn't break the action.
 */
// notify_user is added by a new migration, so it isn't in the generated types yet.
type NotifyRpc = (
  fn: "notify_user",
  args: { _to: string; _kind: NotifyKind; _team_id: string | null },
) => PromiseLike<{ data: unknown; error: { message: string } | null }>;

export async function notifyUser(to: string, kind: NotifyKind, teamId?: string | null): Promise<boolean> {
  try {
    const { data, error } = await (supabase.rpc as unknown as NotifyRpc).call(supabase, "notify_user", {
      _to: to,
      _kind: kind,
      _team_id: teamId ?? null,
    });
    if (error) {
      console.error("Notification error:", error.message);
      return false;
    }
    return data === true;
  } catch (e) {
    console.error("Notification error:", e);
    return false;
  }
}
