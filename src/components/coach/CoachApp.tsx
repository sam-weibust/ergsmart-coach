import { useState, useCallback, useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { getSessionUser } from "@/lib/getUser";
import { useTeamBranding } from "@/context/TeamBrandingContext";
import { usePullToRefresh } from "@/hooks/usePullToRefresh";
import { PullToRefreshIndicator } from "@/components/PullToRefresh";
import CoachTodayView from "@/components/dashboard/team-optimization/CoachTodayView";
import CoachTeamList, { TEAM_SECTION_KEYS, useIsOrgAdmin } from "./CoachTeamList";
import CoachConcept2Panel from "./CoachConcept2Panel";
import AthleticDirectorPanel from "./AthleticDirectorPanel";
import CoachSettings from "./CoachSettings";
import ImportTeamPlan from "./ImportTeamPlan";
import GenerateTeamPlan from "./GenerateTeamPlan";
import TeamPlans from "./TeamPlans";
import TeamOptimizationDashboard from "@/components/dashboard/team-optimization/TeamOptimizationDashboard";
import { RegattasSection } from "@/components/dashboard/regattas/RegattasSection";
import OrganizationSection from "@/components/dashboard/OrganizationSection";
import AthleticDirectorDashboard from "@/components/dashboard/AthleticDirectorDashboard";
import { AppStoreBanner } from "@/components/AppStoreBanner";
import { Button } from "@/components/ui/button";
import { Home, Users, Settings, ChevronLeft, Loader2 } from "lucide-react";
import { format } from "date-fns";

type CoachTab = "today" | "team" | "settings";

// Team rows that don't render inside TeamOptimizationDashboard. Everything else
// in TEAM_SECTION_KEYS renders TOD in embedded mode at that section.
const ORG_SECTIONS = new Set(["org_section", "ad_dashboard"]);

interface Props {
  profile: any;
}

const CoachApp = ({ profile }: Props) => {
  const [activeTab, setActiveTab] = useState<CoachTab>("today");
  const [teamSection, setTeamSection] = useState<string | null>(null);
  const queryClient = useQueryClient();
  const { primaryColor, teamName } = useTeamBranding();

  const today = format(new Date(), "EEEE, MMMM d");

  const handleRefresh = useCallback(async () => {
    await queryClient.invalidateQueries();
  }, [queryClient]);

  const { containerRef, pulling, refreshing, progress, threshold } = usePullToRefresh(handleRefresh);

  // Load the coach's primary team
  const { data: coachTeam, isLoading: teamLoading } = useQuery({
    queryKey: ["coach-primary-team", profile?.id],
    queryFn: async () => {
      if (!profile?.id) return null;
      // First check teams where user is coach_id
      const { data: ownedTeams } = await supabase
        .from("teams")
        .select(`
          *,
          team_members(
            id,
            user_id,
            profile:profiles(id, full_name, email, username, role, is_coxswain, best_2k_seconds, best_2k_date, best_6k_seconds, best_6k_date, years_rowing, cox_years_coxing)
          )
        `)
        .eq("coach_id", profile.id)
        .order("created_at", { ascending: false })
        .limit(1);

      if (ownedTeams && ownedTeams.length > 0) return ownedTeams[0];

      // Fallback: check team_coaches table
      const { data: coachRoles } = await supabase
        .from("team_coaches" as any)
        .select("team_id")
        .eq("user_id", profile.id)
        .limit(1);

      if (!coachRoles || coachRoles.length === 0) return null;

      const { data: team } = await supabase
        .from("teams")
        .select(`
          *,
          team_members(
            id,
            user_id,
            profile:profiles(id, full_name, email, username, role, is_coxswain, best_2k_seconds, best_2k_date, best_6k_seconds, best_6k_date, years_rowing, cox_years_coxing)
          )
        `)
        .eq("id", (coachRoles[0] as any).team_id)
        .maybeSingle();

      return team;
    },
    enabled: !!profile?.id,
  });

  const { data: boats = [] } = useQuery({
    queryKey: ["team-boats", coachTeam?.id],
    queryFn: async () => {
      if (!coachTeam?.id) return [];
      const { data } = await supabase
        .from("team_boats")
        .select("*")
        .eq("team_id", coachTeam.id)
        .order("created_at", { ascending: true });
      return data || [];
    },
    enabled: !!coachTeam?.id,
  });

  const teamMembers = coachTeam?.team_members || [];

  const { data: isOrgAdmin = false } = useIsOrgAdmin(profile?.id);

  // Opens the Team tab at a section. Unknown keys (cut features, typos) land
  // on the Team list instead of silently rendering some other screen.
  const openTeamSection = (section: string | null) => {
    setTeamSection(section && TEAM_SECTION_KEYS.has(section) ? section : null);
    setActiveTab("team");
    containerRef.current?.scrollTo({ top: 0 });
  };

  const NAV_TABS = [
    { id: "today" as CoachTab, label: "Today", icon: Home },
    { id: "team" as CoachTab, label: "Team", icon: Users },
    { id: "settings" as CoachTab, label: "Settings", icon: Settings },
  ];

  const loadingView = (
    <div className="flex items-center justify-center py-12">
      <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
    </div>
  );

  // Team-less coach: every team section needs a team. Send them to the
  // Create Team form in Settings.
  const noTeamView = (backLabel?: string) => (
    <div className="flex flex-col items-center justify-center py-12 gap-4 text-center px-6">
      <p className="text-muted-foreground text-sm">You don't have a team yet.</p>
      <p className="text-xs text-muted-foreground">
        Create one to start building lineups, plans and practices.
      </p>
      <Button onClick={() => { setTeamSection(null); setActiveTab("settings"); }}>
        <Settings className="h-4 w-4 mr-2" />
        Create your team
      </Button>
      {backLabel && (
        <Button variant="ghost" size="sm" onClick={() => setTeamSection(null)}>
          {backLabel}
        </Button>
      )}
    </div>
  );

  const renderTeamSection = (section: string) => {
    // Organization rows don't need a team, only an organization_admins row.
    if (ORG_SECTIONS.has(section)) {
      if (!isOrgAdmin) return null;
      return section === "org_section"
        ? <OrganizationSection profile={profile} />
        : <AthleticDirectorDashboard profile={profile} />;
    }

    if (!coachTeam) {
      if (teamLoading) return loadingView;
      return noTeamView("Back to Team");
    }

    switch (section) {
      case "import_team_plan":
        return <ImportTeamPlan teamId={coachTeam.id} coachId={profile.id} />;
      case "generate_team_plan_default":
        return <GenerateTeamPlan teamId={coachTeam.id} coachId={profile.id} profile={profile} />;
      case "team_plans":
        return <TeamPlans teamId={coachTeam.id} coachId={profile.id} />;
      case "concept2":
        return <CoachConcept2Panel onNavigate={openTeamSection} />;
      case "regattas":
        return <RegattasSection profile={profile} isCoach={true} />;
      case "organization":
        return <AthleticDirectorPanel teamId={coachTeam.id} />;
      default:
        return (
          <TeamOptimizationDashboard
            key={section}
            teamId={coachTeam.id}
            teamName={coachTeam.name}
            teamMembers={teamMembers}
            isCoach={true}
            profile={profile}
            initialSection={section}
            embedded
          />
        );
    }
  };

  const renderContent = () => {
    if (activeTab === "settings") {
      return <CoachSettings profile={profile} coachTeam={coachTeam} />;
    }

    if (activeTab === "team") {
      const section =
        teamSection && TEAM_SECTION_KEYS.has(teamSection) && (!ORG_SECTIONS.has(teamSection) || isOrgAdmin)
          ? teamSection
          : null;
      if (!section) {
        return <CoachTeamList profile={profile} onNavigate={openTeamSection} />;
      }
      return (
        <div className="space-y-3">
          <button
            type="button"
            onClick={() => setTeamSection(null)}
            className="-ml-1 inline-flex min-h-[44px] items-center gap-1 px-1 text-sm text-muted-foreground transition-colors hover:text-foreground"
          >
            <ChevronLeft className="h-4 w-4" strokeWidth={1.5} />
            Team
          </button>
          {renderTeamSection(section)}
        </div>
      );
    }

    // Today tab
    if (teamLoading) return loadingView;

    if (!coachTeam) return noTeamView();

    return (
      <CoachTodayView
        teamId={coachTeam.id}
        teamName={coachTeam.name}
        teamMembers={teamMembers}
        profile={profile}
        boats={boats}
        seasonId={null}
        onNavigate={openTeamSection}
      />
    );
  };

  const displayTeamName = teamName || coachTeam?.name || "CrewSync";

  return (
    <div className="h-screen bg-background flex flex-col overflow-hidden">
      <AppStoreBanner />

      {/* Header — team name left, today's date right. No logo, no avatar, no
          extra chrome: a thin border-bottom is the only separator. */}
      <header
        className="border-b border-white/10 z-20 shrink-0"
        style={{ background: primaryColor, paddingTop: "env(safe-area-inset-top, 0px)" }}
      >
        <div className="px-4 py-3 flex items-center justify-between">
          <span className="font-semibold text-lg text-white truncate min-w-0">{displayTeamName}</span>
          {activeTab === "today" && (
            <span className="text-white/70 text-base shrink-0">{today}</span>
          )}
        </div>
      </header>

      {/* Content area */}
      <div
        ref={containerRef}
        className="flex-1 overflow-y-auto relative"
        style={{ WebkitOverflowScrolling: "touch" }}
      >
        <div className="h-[3px] w-full shrink-0" style={{ background: primaryColor }} />
        <PullToRefreshIndicator progress={progress} refreshing={refreshing} threshold={threshold} />
        <main
          className="container mx-auto px-4 py-4"
          style={{
            paddingBottom: "calc(env(safe-area-inset-bottom, 0px) + 5rem)",
            transform:
              pulling || refreshing
                ? `translateY(${Math.min(progress, threshold)}px)`
                : undefined,
            transition: refreshing ? "transform 0.2s" : undefined,
          }}
        >
          {renderContent()}
        </main>
      </div>

      {/* Bottom nav */}
      <div
        className="fixed bottom-0 left-0 right-0 z-50 bg-card border-t border-border shadow-lg"
        style={{ paddingBottom: "env(safe-area-inset-bottom, 0px)" }}
      >
        <div className="flex justify-around items-center h-16 px-1">
          {NAV_TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => {
                  // Tapping a tab always lands on its root (Team -> list).
                  setTeamSection(null);
                  setActiveTab(tab.id);
                }}
                className="flex flex-col items-center justify-center gap-1 flex-1 min-h-[44px] relative transition-colors"
              >
                <Icon
                  className="h-5 w-5"
                  strokeWidth={1.5}
                  style={{ color: isActive ? primaryColor : "rgb(var(--text-tertiary))" }}
                />
                <span
                  className="text-xs font-medium"
                  style={{ color: isActive ? primaryColor : "rgb(var(--text-tertiary))" }}
                >
                  {tab.label}
                </span>
                {isActive && (
                  <div
                    className="absolute top-0 w-8 h-[2px] rounded-b-full"
                    style={{ background: primaryColor }}
                  />
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export default CoachApp;
