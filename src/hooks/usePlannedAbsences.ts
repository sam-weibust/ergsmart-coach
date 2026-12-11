import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { PlannedAbsence } from "../../supabase/functions/_shared/coach/absences.ts";

/**
 * Planned absences for a team that overlap [from, to]. Coaches get the whole
 * team; an athlete gets only their own (RLS). Returns [] while the
 * planned_absences table doesn't exist yet, so nothing breaks before the
 * migration is applied.
 */
export function usePlannedAbsences(teamId: string | null | undefined, from: string, to: string, userId?: string) {
  return useQuery({
    queryKey: ["planned-absences", teamId, from, to, userId ?? "team"],
    enabled: !!teamId,
    queryFn: async (): Promise<{ available: boolean; absences: PlannedAbsence[] }> => {
      let q = (supabase as any)
        .from("planned_absences")
        .select("id, user_id, start_date, end_date, reason, note")
        .eq("team_id", teamId)
        .lte("start_date", to)
        .gte("end_date", from)
        .order("start_date", { ascending: true });
      if (userId) q = q.eq("user_id", userId);
      const { data, error } = await q;
      if (error) return { available: false, absences: [] };
      return { available: true, absences: data ?? [] };
    },
  });
}
