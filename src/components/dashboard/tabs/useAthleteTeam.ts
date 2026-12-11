import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

/**
 * Team roster (with profiles) and boats for the athlete shell.
 *
 * Several shared team components (TeamMessageBoard, DirectMessages,
 * ErgAssignments, TeamCalendar, TeamErgLeaderboard) take `teamMembers` and
 * `boats` in the same shape CoachApp loads them, so this mirrors that query.
 */
export function useAthleteTeam(teamId: string | null) {
  const { data: teamMembers = [] } = useQuery({
    queryKey: ["athlete-team-members", teamId],
    enabled: !!teamId,
    queryFn: async () => {
      const { data } = await supabase
        .from("team_members")
        .select(
          "id, user_id, profile:profiles(id, full_name, email, username, role, is_coxswain, best_2k_seconds, best_2k_date, best_6k_seconds, best_6k_date, years_rowing, cox_years_coxing)",
        )
        .eq("team_id", teamId as string);
      return (data || []) as any[];
    },
  });

  const { data: boats = [] } = useQuery({
    queryKey: ["team-boats", teamId],
    enabled: !!teamId,
    queryFn: async () => {
      const { data } = await supabase
        .from("team_boats")
        .select("*")
        .eq("team_id", teamId as string)
        .order("created_at", { ascending: true });
      return (data || []) as any[];
    },
  });

  return { teamMembers, boats };
}
