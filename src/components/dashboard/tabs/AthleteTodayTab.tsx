import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { ChevronRight, ClipboardList } from "@/lib/icons";
import { cn } from "@/lib/utils";
import {
  isLiftSession, sessionZone, sessionTitle, sessionTargetSplit, sessionRate, sessionPieces,
} from "@/lib/planSchema";
import type { AthleteTabProps } from "./types";
import { AttendanceCard, WorkoutCard, LineupCard, localToday, useTodayLineups } from "./teamSections";
import { SubViewSheet } from "./athleteUi";
import { useAthleteTeam } from "./useAthleteTeam";
import { planDayForToday } from "./planToday";
import AthleteErgAssignment from "@/components/dashboard/team-optimization/AthleteErgAssignment";
import TeamMessageBoard from "@/components/dashboard/team-optimization/TeamMessageBoard";
import DirectMessages from "@/components/dashboard/team-optimization/DirectMessages";
import PracticeDetail from "@/components/dashboard/team-optimization/PracticeDetail";
import PlannedAbsencesCard from "@/components/dashboard/team-optimization/PlannedAbsencesCard";
import ConditionsPanel from "@/components/dashboard/team-optimization/ConditionsPanel";
import CaptainTools from "@/components/dashboard/team-optimization/CaptainTools";
import MakeupCard from "@/components/dashboard/team-optimization/MakeupCard";
import RacePlanCard from "@/components/dashboard/team-optimization/RacePlanCard";
import PollsPanel from "@/components/dashboard/team-optimization/PollsPanel";
import { useCaptains } from "@/components/dashboard/team-optimization/CaptainsPanel";

/**
 * ATHLETE TODAY — everything an athlete needs for today's practice, in order:
 * attendance check-in, the coach's published workout, my seat, today's session
 * from my plan, assigned erg pieces (tap to enter a result), and messages.
 * Coxswains also get Log Practice.
 */

// ─── Today's session from my plan ────────────────────────────────────────────

function PlanSessionCard({ userId, onOpenPlan }: { userId: string; onOpenPlan: () => void }) {
  const { data: plans = [], isLoading } = useQuery({
    queryKey: ["today-plan-sessions", userId],
    enabled: !!userId,
    queryFn: async () => {
      const { data } = await (supabase.from("workout_plans") as any)
        .select("id, title, workout_data, created_at, start_date, is_coach_assigned")
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .limit(20);
      return (data || []) as any[];
    },
  });

  // Newest team plan first, then newest personal plan.
  const teamPlan = plans.find((p) => p.is_coach_assigned);
  const personalPlan = plans.find((p) => !p.is_coach_assigned);
  const entries = [
    teamPlan && { source: "Team plan", plan: teamPlan },
    personalPlan && { source: "My plan", plan: personalPlan },
  ].filter(Boolean) as { source: string; plan: any }[];

  const sessions = entries
    .map((e) => ({ ...e, today: planDayForToday(e.plan) }))
    .filter((e) => e.today);

  return (
    <div>
      <p className="label-caption mb-2">From your plan</p>
      {isLoading ? (
        <p className="text-sm text-subtle">Loading…</p>
      ) : sessions.length === 0 ? (
        <button type="button" onClick={onOpenPlan} className="flex w-full items-center justify-between gap-2 text-left">
          <span className="text-sm italic text-subtle">
            {entries.length === 0 ? "No plan yet. Open Plan to see your team plan or build your own." : "Nothing scheduled from your plan today."}
          </span>
          <ChevronRight className="h-4 w-4 shrink-0 text-subtle" strokeWidth={1.5} />
        </button>
      ) : (
        <div className="divide-y divide-border">
          {sessions.map(({ source, plan, today }) => {
            const day = today!.day;
            const isRest = !day || day.is_rest === true;
            const session = day?.required ?? day?.ergWorkout ?? day?.workout ?? null;
            const zone = isRest ? null : sessionZone(session);
            const lift = !isRest && (isLiftSession(session) || !!day?.strengthWorkout) && !zone;
            const meta = isRest
              ? []
              : [zone, sessionPieces(session), sessionTargetSplit(session) && `@ ${sessionTargetSplit(session)}`, sessionRate(session) && `r${sessionRate(session)}`].filter(Boolean);
            return (
              <button
                key={plan.id}
                type="button"
                onClick={onOpenPlan}
                className="flex w-full items-center gap-3 py-3 text-left first:pt-0 last:pb-0"
              >
                <div className="min-w-0 flex-1">
                  <p className="text-xs text-subtle">
                    {source} · Week {today!.weekNumber} of {today!.weekCount}
                    {today!.phase ? ` · ${today!.phase}` : ""}
                  </p>
                  <p className="mt-0.5 text-base text-foreground">
                    {isRest ? "Rest day" : lift ? "Lift" : sessionTitle(session)}
                  </p>
                  {meta.length > 0 && <p className="text-sm text-muted-foreground">{meta.join(" · ")}</p>}
                </div>
                <ChevronRight className="h-4 w-4 shrink-0 text-subtle" strokeWidth={1.5} />
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ─── Assigned erg pieces ─────────────────────────────────────────────────────

function ErgAssignmentsCard({
  teamId, profile, boats,
}: { teamId: string; profile: any; boats: any[] }) {
  const [selected, setSelected] = useState<any>(null);
  const userId = profile?.id;

  const { data: assignments = [] } = useQuery({
    queryKey: ["athlete-today-erg-assignments", teamId, userId, boats.map((b) => b.id).join(",")],
    enabled: !!userId,
    queryFn: async () => {
      const { data } = await (supabase as any)
        .from("erg_assignments")
        .select("*")
        .eq("team_id", teamId)
        .neq("status", "draft")
        .order("scheduled_date", { ascending: true })
        .limit(50);
      return ((data || []) as any[]).filter((a) => {
        const to: string[] = a.assigned_to || [];
        return to.includes("team") || to.includes(userId) || boats.some((b) => to.includes(b.id));
      });
    },
  });

  const ids = assignments.map((a: any) => a.id);
  const { data: results = {} } = useQuery({
    queryKey: ["athlete-today-erg-results", userId, ids.join(",")],
    enabled: !!userId && ids.length > 0,
    queryFn: async () => {
      const { data } = await (supabase as any)
        .from("erg_assignment_results")
        .select("assignment_id, status")
        .eq("athlete_id", userId)
        .in("assignment_id", ids);
      return ((data || []) as any[]).reduce((acc: Record<string, string>, r: any) => {
        acc[r.assignment_id] = r.status;
        return acc;
      }, {});
    },
  });

  const today = localToday();
  // Open pieces: anything not completed/excused that is due today or earlier,
  // plus anything scheduled for today. Completed pieces from today stay
  // visible so the athlete sees their result went in.
  const visible = (assignments as any[]).filter((a) => {
    const status = (results as Record<string, string>)[a.id];
    const date = a.scheduled_date as string | null;
    if (date === today) return true;
    if (status === "completed" || status === "excused") return false;
    return !date || date <= today;
  }).slice(0, 5);

  return (
    <div>
      <p className="label-caption mb-2">Erg pieces</p>
      {visible.length === 0 ? (
        <p className="text-sm italic text-subtle">No erg pieces assigned for today.</p>
      ) : (
        <div className="divide-y divide-border">
          {visible.map((a: any) => {
            const status = (results as Record<string, string>)[a.id] || "pending";
            const pieces: any[] = a.pieces || [];
            return (
              <button
                key={a.id}
                type="button"
                onClick={() => setSelected(a)}
                className="flex min-h-12 w-full items-center gap-3 py-3 text-left first:pt-0 last:pb-0"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-base text-foreground">{a.title}</p>
                  <p className="text-sm text-muted-foreground">
                    {[a.scheduled_date, pieces.length ? `${pieces.length} piece${pieces.length === 1 ? "" : "s"}` : null]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                </div>
                <span
                  className={cn(
                    "shrink-0 rounded-full px-2 py-0.5 text-xs font-medium",
                    status === "completed" ? "bg-success/15 text-success" : "bg-warning/15 text-warning",
                  )}
                >
                  {status === "completed" ? "Done" : "Enter result"}
                </span>
              </button>
            );
          })}
        </div>
      )}

      <SubViewSheet open={!!selected} title={selected?.title || "Erg piece"} onClose={() => setSelected(null)}>
        {selected && (
          <AthleteErgAssignment assignment={selected} profile={profile} onBack={() => setSelected(null)} />
        )}
      </SubViewSheet>
    </div>
  );
}

// ─── Messages: team board + coach DMs ────────────────────────────────────────

function MessagesSection({
  teamId, teamName, teamMembers, profile, canPin,
}: { teamId: string; teamName: string; teamMembers: any[]; profile: any; canPin: boolean }) {
  const [open, setOpen] = useState<"board" | "dm" | null>(null);

  const { data: latest } = useQuery({
    queryKey: ["latest-board-message", teamId],
    queryFn: async () => {
      const { data } = await (supabase as any)
        .from("team_board_posts")
        .select("content, author:profiles(full_name)")
        .eq("team_id", teamId)
        .is("parent_id", null)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      return data;
    },
  });

  const preview = latest
    ? `${latest.author?.full_name || "Coach"}: ${String(latest.content || "").slice(0, 60)}`
    : "No posts yet";

  return (
    <div>
      <p className="label-caption mb-2">Messages</p>
      <div className="divide-y divide-border">
        <button type="button" onClick={() => setOpen("board")} className="flex min-h-12 w-full items-center gap-3 pb-3 text-left">
          <div className="min-w-0 flex-1">
            <p className="text-base text-foreground">Team board</p>
            <p className="truncate text-sm text-muted-foreground">{preview}</p>
          </div>
          <ChevronRight className="h-4 w-4 shrink-0 text-subtle" strokeWidth={1.5} />
        </button>
        <button type="button" onClick={() => setOpen("dm")} className="flex min-h-12 w-full items-center gap-3 pt-3 text-left">
          <div className="min-w-0 flex-1">
            <p className="text-base text-foreground">Messages with coaches</p>
            <p className="truncate text-sm text-muted-foreground">Visible to all coaches on your team (SafeSport)</p>
          </div>
          <ChevronRight className="h-4 w-4 shrink-0 text-subtle" strokeWidth={1.5} />
        </button>
      </div>

      <SubViewSheet open={open === "board"} title={teamName ? `${teamName} board` : "Team board"} onClose={() => setOpen(null)}>
        <TeamMessageBoard teamId={teamId} teamName={teamName} teamMembers={teamMembers} isCoach={false} profile={profile} canPin={canPin} />
      </SubViewSheet>
      <SubViewSheet open={open === "dm"} title="Messages with coaches" onClose={() => setOpen(null)}>
        <DirectMessages teamId={teamId} teamMembers={teamMembers} isCoach={false} profile={profile} safesportMode={true} />
      </SubViewSheet>
    </div>
  );
}

// ─── Tab ─────────────────────────────────────────────────────────────────────

export default function AthleteTodayTab(props: AthleteTabProps & { onOpenPlan: () => void }) {
  const { userId, profile, teamId, teamName, isCoxswain, onOpenPlan } = props;
  const tid = teamId as string;
  const { teamMembers, boats } = useAthleteTeam(tid);
  const [logPracticeOpen, setLogPracticeOpen] = useState(false);
  const { data: todayLineups = [] } = useTodayLineups(tid);
  const { data: captains = [] } = useCaptains(tid);
  const isCaptain = !!userId && captains.includes(userId);
  const today = localToday();

  return (
    <div className="space-y-3 pb-6">
      <div className="panel">
        <AttendanceCard userId={userId} teamId={tid} />
      </div>
      <PlannedAbsencesCard teamId={tid} userId={userId} />
      {/* Captains run check-in and take attendance */}
      {isCaptain && <CaptainTools teamId={tid} teamMembers={teamMembers} today={today} />}
      {/* Practices missed this week that had a workout */}
      <MakeupCard teamId={tid} />
      {/* The cox's race plan, on race day and the day before */}
      {userId && <RacePlanCard teamId={tid} me={userId} today={today} />}
      {/* Go or no-go from the forecast; hidden until the coach sets a location. */}
      <ConditionsPanel teamId={tid} lineups={todayLineups} canEdit={false} />
      <div className="panel">
        <WorkoutCard teamId={tid} />
      </div>
      <div className="panel">
        <LineupCard teamId={tid} userId={userId} />
      </div>
      <div className="panel">
        <PlanSessionCard userId={userId} onOpenPlan={onOpenPlan} />
      </div>
      <div className="panel">
        <ErgAssignmentsCard teamId={tid} profile={profile} boats={boats} />
      </div>
      {userId && <PollsPanel teamId={tid} teamMembers={teamMembers} me={userId} canAsk={isCaptain} isCoach={false} look="panel" />}
      <div className="panel">
        <MessagesSection teamId={tid} teamName={teamName || "Team"} teamMembers={teamMembers} profile={profile} canPin={isCaptain} />
      </div>

      {isCoxswain && (
        <div className="panel">
          <Button variant="outline" size="lg" className="w-full gap-2" onClick={() => setLogPracticeOpen(true)}>
            <ClipboardList className="h-4 w-4" strokeWidth={1.5} />
            Log Practice
          </Button>
          <SubViewSheet open={logPracticeOpen} title="Log Practice" onClose={() => setLogPracticeOpen(false)}>
            <PracticeDetail teamId={tid} isCoach={false} profile={profile} seasonId={null} />
          </SubViewSheet>
        </div>
      )}
    </div>
  );
}
