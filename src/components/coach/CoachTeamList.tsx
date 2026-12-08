import { useQuery } from "@tanstack/react-query";
import { ChevronRight } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";

export interface TeamListRow {
  key: string;
  label: string;
}

export interface TeamListGroup {
  title: string;
  items: TeamListRow[];
}

/**
 * The coach "Team" tab: a grouped list of every coaching destination.
 *
 * Each row's `key` is a section key. CoachApp decides how to render it:
 * plan screens, Concept2, Regattas, Athletic Director and Organization
 * render directly; everything else renders TeamOptimizationDashboard in
 * embedded mode at that section.
 *
 * Cut in the team-first rework (UI only, files stay on disk): Load
 * Management, Workout Comparison, Team Training Plan, Training Philosophy
 * and "Generate Plan — My Style".
 */
export const TEAM_GROUPS: TeamListGroup[] = [
  {
    title: "Lineups",
    items: [
      { key: "lineups", label: "Lineup Builder" },
      { key: "seat_racing", label: "Seat Racing" },
      { key: "race_optimizer", label: "AI Lineup Optimizer" },
      { key: "coach_ai", label: "Coach AI Assistant" },
      { key: "lineup_history", label: "Lineup History" },
      { key: "calendar", label: "Practice Calendar" },
      { key: "practice_detail", label: "Practice Log" },
      { key: "onwater", label: "On-Water Results" },
      { key: "boat_perf", label: "Boat Performance" },
    ],
  },
  {
    title: "Plans",
    items: [
      { key: "generate_team_plan_default", label: "Generate Team Plan" },
      { key: "import_team_plan", label: "Import Your Existing Plan" },
      { key: "team_plans", label: "Team Plans" },
    ],
  },
  {
    title: "Erg",
    items: [
      { key: "erg_assignments", label: "Erg Assignments" },
      { key: "erg_scores", label: "Erg Results" },
      { key: "leaderboard", label: "Team Leaderboard" },
      { key: "history", label: "Workout History" },
      { key: "concept2", label: "Concept2" },
    ],
  },
  {
    title: "Staff and Branding",
    items: [
      { key: "coaches", label: "Coaching Staff" },
      { key: "branding", label: "Team Branding" },
      { key: "messages", label: "Direct Messages" },
      { key: "board", label: "Message Board" },
    ],
  },
  {
    title: "Program",
    items: [
      { key: "overview", label: "Team Overview & Season Recap" },
      { key: "settings", label: "Season Management" },
      { key: "season_analytics", label: "Multi-Season Analytics" },
      { key: "regattas", label: "Regattas" },
      { key: "recruiting_portal", label: "Recruiting Hub" },
      { key: "recruiting", label: "Recruiting Gaps" },
      { key: "parent_emails", label: "Parent Emails" },
      { key: "organization", label: "Athletic Director" },
      { key: "depth", label: "Equipment Inventory" },
    ],
  },
];

/** Only shown when the coach has an organization_admins row. */
export const ORGANIZATION_GROUP: TeamListGroup = {
  title: "Organization",
  items: [
    { key: "org_section", label: "Organization" },
    { key: "ad_dashboard", label: "Athletic Director Dashboard" },
  ],
};

const ALL_ROWS = [...TEAM_GROUPS, ORGANIZATION_GROUP].flatMap((g) => g.items);

/** Every section key the Team tab can open. Anything else falls back to the list. */
export const TEAM_SECTION_KEYS = new Set(ALL_ROWS.map((r) => r.key));

export const teamSectionLabel = (key: string) =>
  ALL_ROWS.find((r) => r.key === key)?.label ?? "";

/** Shared by CoachTeamList and CoachApp so the org rows are gated the same way. */
export const useIsOrgAdmin = (profileId: string | undefined) =>
  useQuery({
    queryKey: ["coach-org-admin", profileId],
    queryFn: async () => {
      if (!profileId) return false;
      const { data } = await supabase
        .from("organization_admins")
        .select("id")
        .eq("user_id", profileId)
        .limit(1);
      return (data?.length ?? 0) > 0;
    },
    enabled: !!profileId,
    staleTime: 5 * 60 * 1000,
  });

interface Props {
  profile: any;
  onNavigate: (section: string) => void;
}

const CoachTeamList = ({ profile, onNavigate }: Props) => {
  const { data: isOrgAdmin = false } = useIsOrgAdmin(profile?.id);
  const groups = isOrgAdmin ? [...TEAM_GROUPS, ORGANIZATION_GROUP] : TEAM_GROUPS;

  return (
    <div className="space-y-6 pb-6">
      <h1 className="text-xl font-semibold text-foreground px-1">Team</h1>
      {groups.map((group) => (
        <div key={group.title}>
          <h2 className="label-caption px-1 pb-2">{group.title}</h2>
          <div className="rounded-lg bg-surface-2 overflow-hidden">
            {group.items.map((item, index) => (
              <button
                key={item.key}
                type="button"
                onClick={() => onNavigate(item.key)}
                className={`flex h-12 w-full items-center justify-between gap-3 px-4 text-left transition-colors hover:bg-surface-3 active:bg-surface-3 ${
                  index !== group.items.length - 1 ? "border-b border-border" : ""
                }`}
              >
                <span className="truncate text-base text-foreground">{item.label}</span>
                <ChevronRight className="h-4 w-4 shrink-0 text-subtle" strokeWidth={1.5} />
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
};

export default CoachTeamList;
