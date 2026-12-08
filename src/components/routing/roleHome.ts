import { supabase } from "@/integrations/supabase/client";

/**
 * Role-based home path for a signed-in user.
 * Coaches and head coaches land on the coach Today view; everyone else on /dashboard.
 */
export async function getRoleHomePath(userId: string): Promise<string> {
  try {
    const { data: p } = await supabase.from("profiles").select("user_type, role").eq("id", userId).maybeSingle();
    const role = (p as any)?.user_type || (p as any)?.role;
    if (role === "coach" || role === "head_coach") return "/teams/today";
  } catch {}
  return "/dashboard";
}
