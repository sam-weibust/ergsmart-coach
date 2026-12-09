import { useEffect, useState, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { LogOut, Sparkles, Users, Settings, X, Sun, CalendarRange } from "lucide-react";
import { usePullToRefresh } from "@/hooks/usePullToRefresh";
import { PullToRefreshIndicator } from "@/components/PullToRefresh";
import { NotificationBell } from "@/components/dashboard/NotificationBell";
import crewsyncLogo from "@/assets/crewsync-logo-icon.jpg";
import { getSessionUser } from '@/lib/getUser';
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { getLocalDate } from "@/lib/dateUtils";
import { AppStoreBanner } from "@/components/AppStoreBanner";
import { TourProvider } from "@/components/tour/TourContext";
import { TourOverlay } from "@/components/tour/TourOverlay";
import { WelcomeModal } from "@/components/tour/WelcomeModal";
import { useTeamBranding } from "@/context/TeamBrandingContext";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import AthleteTodayTab from "@/components/dashboard/tabs/AthleteTodayTab";
import PlanTab from "@/components/dashboard/tabs/PlanTab";
import TeamHubTab from "@/components/dashboard/tabs/TeamHubTab";
import SettingsTab from "@/components/dashboard/tabs/SettingsTab";
import { JoinTeamState } from "@/components/dashboard/tabs/teamSections";
import AthleticDirectorDashboard from "@/components/dashboard/AthleticDirectorDashboard";
import { isCoachUser } from "@/components/routing/roleHome";
import type { AthleteTabProps } from "@/components/dashboard/tabs/types";

// ─── ATHLETE SHELL CONSTANTS ─────────────────────────────────────────────────
//
// CrewSync is team-first: the athlete shell has four tabs, and an athlete who
// is not on a team sees only the join-code screen. Athletic directors
// (user_type "organizer") get the AD dashboard instead.

type AthleteTabId = "today" | "plan" | "team" | "settings";

/**
 * Legacy section ids still used by a few callers (the product tour's
 * `navTo: { section }` steps, old deep links). Mapped onto the four tabs;
 * unknown ids land on Today.
 */
const SECTION_TO_TAB: Record<string, AthleteTabId> = {
  dashboard: "today",
  today: "today",
  training: "plan",
  plan: "plan",
  performance: "plan",
  teams: "team",
  team: "team",
  regattas: "team",
  competition: "team",
  settings: "settings",
};

// ─── ROLE CONSTANTS & VISIBILITY ─────────────────────────────────────────────

const ROLES = [
  { value: "rower",     label: "Athlete",   description: "I train and compete",           icon: "🚣" },
  { value: "coxswain",  label: "Coxswain",  description: "I steer and call",              icon: "🎙️" },
  { value: "coach",     label: "Coach",     description: "I coach a team",                icon: "📋" },
  { value: "organizer", label: "Organizer", description: "I manage regattas and clubs",   icon: "🏆" },
] as const;

// ─── MAIN DASHBOARD ───────────────────────────────────────────────────────────

const Dashboard = () => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { logoUrl: teamLogo, primaryColor: teamColor, teamName, teamId: branding_teamId } = useTeamBranding();
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<AthleteTabId>("today");
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [selectedRole, setSelectedRole] = useState<string | null>(null);
  const [onboardingProfile, setOnboardingProfile] = useState<{
    full_name: string | null;
    experience_level: string | null;
    goals: string | null;
  } | null>(null);

  /**
   * Section navigation, mapped onto the 4-tab shell.
   *
   * Kept because TourProvider steps and the onboarding dialog address the app
   * by section id. Unknown ids fall back to Today.
   */
  const navTo = useCallback((section: string, _sub?: string) => {
    setActiveTab(SECTION_TO_TAB[section] ?? "today");
  }, []);

  const handleRefresh = useCallback(async () => {
    await queryClient.invalidateQueries();
  }, [queryClient]);

  const { containerRef, pulling, refreshing, progress, threshold } = usePullToRefresh(handleRefresh);

  useEffect(() => {
    // Use getSession() (reads localStorage cache, no network call) so the
    // dashboard unblocks immediately on page load / navigation after login.
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (!session) { navigate("/auth"); return; }
      setLoading(false);
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_OUT" || (event === "TOKEN_REFRESHED" && !session)) {
        navigate("/auth");
        queryClient.clear();
      }
      // On SIGNED_IN / INITIAL_SESSION: ensure loading is cleared and queries
      // are refetched so stale-while-revalidate data is fresh after login.
      if ((event === "SIGNED_IN" || event === "INITIAL_SESSION") && session) {
        setLoading(false);
        queryClient.invalidateQueries();
      }
    });

    return () => subscription.unsubscribe();
  }, [navigate, queryClient]);

  // ── First-time onboarding check ────────────────────────────────────────────
  useEffect(() => {
    if (loading) return;
    (async () => {
      try {
        const dismissed = localStorage.getItem("onboardingDismissed");
        if (dismissed && Date.now() - parseInt(dismissed) < 24 * 60 * 60 * 1000) return;

        const { data: { session } } = await supabase.auth.getSession();
        if (!session?.user) return;

        const { data: p } = await supabase
          .from("profiles")
          .select("full_name, age, weight, height, experience_level, goals")
          .eq("id", session.user.id)
          .maybeSingle();

        if (!p) return;
        const incomplete = !p.full_name || !p.experience_level || !p.goals;
        if (incomplete) {
          setOnboardingProfile({ full_name: p.full_name, experience_level: p.experience_level, goals: p.goals });
          setShowOnboarding(true);
        }
      } catch {}
    })();
  }, [loading]);

  // ── Midnight date-change detector ─────────────────────────────────────────
  useEffect(() => {
    let lastDate = getLocalDate();
    const id = setInterval(() => {
      const current = getLocalDate();
      if (current === lastDate) return;
      lastDate = current;
      // Invalidate all time-sensitive queries so the new day's data loads
      queryClient.invalidateQueries({ queryKey: ["team-tab-checkin"] });
      queryClient.invalidateQueries({ queryKey: ["team-tab-daily-workout"] });
      queryClient.invalidateQueries({ queryKey: ["team-tab-practice-entry"] });
      queryClient.invalidateQueries({ queryKey: ["team-tab-lineups"] });
      queryClient.invalidateQueries({ queryKey: ["athlete-today-erg-assignments"] });
      queryClient.invalidateQueries({ queryKey: ["wellness-checkin-today"] });
      queryClient.invalidateQueries({ queryKey: ["today-plan-sessions"] });
      queryClient.invalidateQueries({ queryKey: ["upcoming-regattas"] });
    }, 60_000);
    return () => clearInterval(id);
  }, [queryClient]);

  const { data: profile } = useQuery({
    queryKey: ["profile"],
    queryFn: async () => {
      const user = await getSessionUser();
      if (!user) return null;
      const { data } = await supabase.from("profiles").select("*").eq("id", user.id).maybeSingle();
      return data;
    },
    enabled: !loading,
  });

  const handleLogout = async () => {
    await supabase.auth.signOut();
    navigate("/auth");
  };

  const userRole: string | null = (profile as any)?.user_type ?? null;

  const isCox =
    profile != null &&
    (
      (profile as any)?.role === "coxswain" ||
      userRole === "coxswain" ||
      (profile as any)?.is_coxswain === true
    );

  // Redirect coaches (by role, or because they own/coach a team) to the
  // dedicated coach experience. Until that check finishes, hold the spinner so
  // a coach never sees the athlete join-code gate flash.
  const [coachCheckDone, setCoachCheckDone] = useState(false);
  useEffect(() => {
    if (!profile) return;
    let cancelled = false;
    isCoachUser((profile as any).id, profile).then((isCoach) => {
      if (cancelled) return;
      if (isCoach) navigate("/teams/today", { replace: true });
      else setCoachCheckDone(true);
    });
    return () => { cancelled = true; };
  }, [profile, navigate]);

  // Accept coach invite from URL token
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const inviteToken = params.get("accept_coach_invite");
    if (!inviteToken || !profile) return;

    // Drop the token from the URL up front, so it is gone on both the success
    // and the failure path. The old code only cleared it after a successful
    // insert, so a failing invite re-attempted on every re-render. Clearing
    // before the await also means a re-run of this effect (profile refetch,
    // StrictMode double-invoke) reads no token and bails instead of firing a
    // second, now-guaranteed-to-fail accept.
    const url = new URL(window.location.href);
    url.searchParams.delete("accept_coach_invite");
    window.history.replaceState({}, "", url.toString());

    (async () => {
      // Single SECURITY DEFINER RPC. The old flow (select invite → read
      // profiles.email → self-insert team_coaches → stamp accepted_at) could
      // never succeed: team_coaches_insert requires the caller to already be
      // head coach of the team, and the `if (!error)` guard meant the invite
      // was never marked accepted, so the link silently no-opped forever.
      // The RPC validates the token, checks the caller's email against
      // auth.users, inserts idempotently and stamps accepted_at.
      // Cast: types.ts has not been regenerated with the new RPC yet.
      const { data, error } = await (supabase as any).rpc("accept_coach_invite", {
        p_token: inviteToken,
      });

      if (error) {
        toast.error("Could not accept coach invite", { description: error.message });
        return;
      }

      // RETURNS TABLE → data is an array of { team_id, team_name }.
      const result = (data as { team_id: string; team_name: string }[] | null)?.[0];
      if (!result) {
        toast.error("Could not accept coach invite", {
          description: "Invite not found, already accepted, or expired",
        });
        return;
      }

      toast.success("Welcome to the coaching staff!", {
        description: `You now have coach access to ${result.team_name}.`,
      });
    })();
  }, [profile]);

  // Accept AD invite from URL token
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const adToken = params.get("accept_ad_invite");
    if (!adToken || !profile) return;

    (async () => {
      const user = await getSessionUser();
      if (!user) return;

      const { data: invite } = await supabase
        .from("team_athletic_directors" as any)
        .select("*")
        .eq("token", adToken)
        .eq("status", "pending")
        .maybeSingle();

      if (!invite) return;

      // Update invite record to accepted
      const { error } = await supabase
        .from("team_athletic_directors" as any)
        .update({ user_id: user.id, status: "accepted", joined_at: new Date().toISOString() })
        .eq("id", (invite as any).id);

      if (!error) {
        // Ensure user has organizer role
        await supabase.from("profiles").update({ user_type: "organizer" }).eq("id", user.id);

        const url = new URL(window.location.href);
        url.searchParams.delete("accept_ad_invite");
        window.history.replaceState({}, "", url.toString());

        queryClient.invalidateQueries({ queryKey: ["profile"] });
        toast.success("Athletic Director access granted!", { description: "You now have oversight access to this team." });
      }
    })();
  }, [profile]);

  const { data: userTeams } = useQuery({
    queryKey: ["user-team-memberships"],
    queryFn: async () => {
      const user = await getSessionUser();
      if (!user) return [];
      const { data } = await supabase.from("team_members").select("team_id").eq("user_id", user.id);
      return data || [];
    },
    enabled: !loading,
  });

  // ── Team membership (the gate) ────────────────────────────────────────────
  // userTeams is undefined while loading; treat membership as unknown then.
  const teamsLoaded = userTeams !== undefined;
  const memberTeamIds: string[] = (userTeams || []).map((t: any) => t.team_id);
  const hasTeam = teamsLoaded && memberTeamIds.length > 0;
  const isOrganizer = (profile as any)?.user_type === "organizer";

  // Team identity comes from TeamBrandingContext, but its localStorage cache
  // can hold a team the athlete has since left. Only trust it when it matches
  // a real team_members row; otherwise use the first membership.
  const shellTeamId = branding_teamId && memberTeamIds.includes(branding_teamId)
    ? branding_teamId
    : memberTeamIds[0] ?? null;
  const shellTeamName = shellTeamId === branding_teamId ? teamName ?? null : null;
  const shellTeamColor = teamColor;

  // Whole-shell refresh handed to tab components (mirrors pull-to-refresh).
  const handleTabRefresh = useCallback(async () => {
    await queryClient.invalidateQueries();
  }, [queryClient]);

  const athleteTabProps: AthleteTabProps = {
    userId: (profile as any)?.id ?? "",
    profile,
    teamId: shellTeamId,
    teamName: shellTeamName,
    teamColor: shellTeamColor,
    isCoxswain: !!isCox,
    onRefresh: handleTabRefresh,
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <div className="relative">
            <div
              className="w-16 h-16 rounded-full border-4 animate-spin"
              style={{ borderColor: `${teamColor}30`, borderTopColor: teamColor }}
            />
            <Sparkles
              className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 h-6 w-6 animate-pulse-soft"
              style={{ color: teamColor }}
            />
          </div>
          <p className="text-muted-foreground font-medium">Loading your training...</p>
        </div>
      </div>
    );
  }

  // ── Athlete/coxswain 4-tab bar ────────────────────────────────────────────
  const athleteTabs: { id: AthleteTabId; label: string; icon: React.ElementType }[] = [
    { id: "today", label: "Today", icon: Sun },
    { id: "plan", label: "Plan", icon: CalendarRange },
    { id: "team", label: "Team", icon: Users },
    { id: "settings", label: "Settings", icon: Settings },
  ];

  const renderActiveTab = () => {
    switch (activeTab) {
      case "today":
        return <AthleteTodayTab {...athleteTabProps} onOpenPlan={() => setActiveTab("plan")} />;
      case "plan":
        return <PlanTab {...athleteTabProps} />;
      case "team":
        return <TeamHubTab {...athleteTabProps} />;
      case "settings":
        return <SettingsTab {...athleteTabProps} />;
      default:
        return null;
    }
  };

  // Membership or profile still loading: hold on the spinner rather than
  // flashing the join screen at someone who is on a team.
  if (!teamsLoaded || !profile || !coachCheckDone) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div
          className="w-10 h-10 rounded-full border-4 animate-spin"
          style={{ borderColor: `${teamColor}30`, borderTopColor: teamColor }}
        />
      </div>
    );
  }

  // ── Athletic directors: oversight dashboard, no join code needed ──────────
  if (isOrganizer && !hasTeam) {
    return (
      <div className="min-h-screen bg-background">
        <header
          className="border-b border-border px-4 py-3 flex items-center justify-between"
          style={{ paddingTop: "calc(env(safe-area-inset-top, 0px) + 0.75rem)" }}
        >
          <span className="text-lg font-semibold text-foreground">Athletic Director</span>
          <Button onClick={handleLogout} variant="ghost" size="sm" className="gap-2">
            <LogOut className="h-4 w-4" strokeWidth={1.5} />
            Sign out
          </Button>
        </header>
        <main className="max-w-5xl mx-auto px-4 py-6" style={{ paddingBottom: "calc(env(safe-area-inset-bottom, 0px) + 2rem)" }}>
          <AthleticDirectorDashboard profile={profile} />
        </main>
      </div>
    );
  }

  // ── No team: join-code screen only. CrewSync has no solo mode. ───────────
  if (!hasTeam || !shellTeamId) {
    return (
      <div
        className="min-h-screen bg-background flex flex-col"
        style={{ paddingTop: "env(safe-area-inset-top, 0px)", paddingBottom: "env(safe-area-inset-bottom, 0px)" }}
      >
        <div className="flex justify-end px-4 py-3">
          <Button onClick={handleLogout} variant="ghost" size="sm" className="gap-2 text-muted-foreground">
            <LogOut className="h-4 w-4" strokeWidth={1.5} />
            Sign out
          </Button>
        </div>
        <div className="flex-1 flex flex-col items-center justify-center px-4">
          <img src={crewsyncLogo} alt="CrewSync" className="h-14 w-14 rounded-xl object-cover mb-6" />
          <JoinTeamState
            profile={profile}
            onRefresh={async () => {
              await queryClient.invalidateQueries({ queryKey: ["user-team-memberships"] });
              await queryClient.invalidateQueries({ queryKey: ["global-team-branding"] });
              setActiveTab("today");
            }}
          />
          <p className="mt-2 max-w-xs text-center text-sm text-muted-foreground">
            CrewSync works with your team. Coaches find the join code in Settings.
          </p>
        </div>
      </div>
    );
  }

  return (
    <TourProvider profile={profile} onNavTo={navTo}>
    <div className="h-screen bg-background flex flex-col overflow-hidden">
      <WelcomeModal />
      <TourOverlay />
      <AppStoreBanner />

      {/* ── First-time onboarding dialog ─────────────────────────────────── */}
      <Dialog open={showOnboarding}>
        <DialogContent
          className="sm:max-w-md"
          onInteractOutside={(e) => e.preventDefault()}
        >
          <DialogHeader>
            <DialogTitle>Welcome to CrewSync 🚣</DialogTitle>
            <DialogDescription>
              Complete your profile so your coach's team plan can be personalized to you.
            </DialogDescription>
          </DialogHeader>

          {/* Step 1: Role selection */}
          <div className="space-y-2">
            <p className="text-sm font-medium">I am a…</p>
            <div className="grid grid-cols-2 gap-2">
              {ROLES.map((role) => (
                <button
                  key={role.value}
                  type="button"
                  onClick={() => setSelectedRole(role.value)}
                  className={cn(
                    "cursor-pointer rounded-xl border-2 p-4 text-center transition-all",
                    selectedRole === role.value
                      ? "border-primary bg-primary/10"
                      : "border-border hover:border-primary/50"
                  )}
                >
                  <div className="text-2xl mb-1">{role.icon}</div>
                  <p className="text-sm font-semibold">{role.label}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">{role.description}</p>
                </button>
              ))}
            </div>
          </div>

          {/* Step 2: Missing profile fields */}
          <div className="space-y-2 py-1">
            <p className="text-sm text-muted-foreground">Your profile also needs:</p>
            <ul className="text-sm space-y-1">
              {!onboardingProfile?.full_name && (
                <li className="flex items-center gap-2">
                  <X className="h-3 w-3 text-destructive" /> Name
                </li>
              )}
              {!onboardingProfile?.experience_level && (
                <li className="flex items-center gap-2">
                  <X className="h-3 w-3 text-destructive" /> Experience level
                </li>
              )}
              {!onboardingProfile?.goals && (
                <li className="flex items-center gap-2">
                  <X className="h-3 w-3 text-destructive" /> Training goals
                </li>
              )}
            </ul>
          </div>

          <Button
            className="w-full"
            disabled={!selectedRole}
            onClick={async () => {
              if (!selectedRole) return;
              try {
                const { data: { session } } = await supabase.auth.getSession();
                if (session?.user) {
                  await supabase.from("profiles").upsert({ id: session.user.id, user_type: selectedRole });
                }
              } catch {}
              setShowOnboarding(false);
              navTo("settings", "profile");
            }}
          >
            Set Up My Profile
          </Button>
          <Button
            variant="ghost"
            className="w-full"
            onClick={() => {
              setShowOnboarding(false);
              try { localStorage.setItem("onboardingDismissed", Date.now().toString()); } catch {}
            }}
          >
            Remind me later
          </Button>
        </DialogContent>
      </Dialog>

      {/* ── Header ────────────────────────────────────────────────────────── */}
      <header
        className="border-b border-white/10 z-20 shadow-sm shrink-0"
        style={{ background: teamColor, paddingTop: "env(safe-area-inset-top, 0px)" }}
      >
        <div className="px-4 py-3 flex justify-between items-center">
          <div className="flex items-center gap-3">
            <img
              src={teamLogo || crewsyncLogo}
              alt={teamName || "CrewSync"}
              className="h-10 w-10 rounded-xl shadow-sm border border-white/20 hover:scale-105 transition-transform cursor-pointer object-cover bg-white/10"
              onClick={() => navTo("dashboard")}
            />
            <span className="font-bold text-lg hidden sm:inline text-white">
              {teamName || "CrewSync"}
            </span>
          </div>
          <div className="flex items-center gap-1 sm:gap-2">
            <NotificationBell />
            <Button
              onClick={handleLogout}
              variant="ghost"
              size="sm"
              className="gap-2 text-white/80 hover:text-white hover:bg-white/10"
            >
              <LogOut className="h-4 w-4" />
              <span className="hidden sm:inline">Logout</span>
            </Button>
          </div>
        </div>
      </header>

      {/* ── Below Header: Sidebar + Content ────────────────────────────────── */}
      <div className="flex flex-1 overflow-hidden">
        {/* ── Content Area ────────────────────────────────────────────────── */}
        <div
          ref={containerRef}
          className="flex-1 overflow-y-auto relative"
          style={{ WebkitOverflowScrolling: "touch" }}
        >
          {/* Team color accent bar */}
          <div className="h-[3px] w-full shrink-0" style={{ background: teamColor }} />
          <PullToRefreshIndicator progress={progress} refreshing={refreshing} threshold={threshold} />
          <main
            className="container mx-auto px-4 py-6 md:pb-8 animate-fade-in"
            style={{
              paddingBottom: "calc(env(safe-area-inset-bottom, 0px) + 5rem)",
              transform:
                pulling || refreshing
                  ? `translateY(${Math.min(progress, threshold)}px)`
                  : undefined,
              transition: refreshing ? "transform 0.2s" : undefined,
            }}
          >
            {/* New 5-tab athlete/coxswain layout — renders on all breakpoints. */}
            <div className="max-w-2xl mx-auto w-full">{renderActiveTab()}</div>
          </main>
        </div>
      </div>

      {/* ── Bottom Nav — athlete/coxswain 5-tab bar (all breakpoints) ───────── */}
      <div
        className="fixed bottom-0 left-0 right-0 z-50 bg-card border-t border-border shadow-lg"
        style={{ paddingBottom: "env(safe-area-inset-bottom, 0px)" }}
      >
        <div className="flex justify-around items-center h-16 px-0.5 max-w-2xl mx-auto">
          {athleteTabs.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                data-tour-id={`tour-tab-${tab.id}`}
                className="relative flex flex-col items-center justify-center gap-1 flex-1 min-w-0 min-h-[44px] transition-colors"
                style={{ color: isActive ? teamColor : undefined }}
              >
                <tab.icon
                  className={`h-5 w-5 ${isActive ? "" : "text-muted-foreground"}`}
                  style={isActive ? { color: teamColor } : undefined}
                />
                <span
                  className={`text-[10px] leading-none max-w-full truncate px-0.5 font-medium ${isActive ? "font-semibold" : "text-muted-foreground"}`}
                  style={isActive ? { color: teamColor } : undefined}
                >
                  {tab.label}
                </span>
                {isActive && (
                  <div className="absolute bottom-0 w-8 h-[2px] rounded-t-full" style={{ background: teamColor }} />
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>
    </TourProvider>
  );
};

export default Dashboard;
