import { useState } from "react";
import type { AthleteTabProps } from "./types";
import { RosterCard, RegattasCard } from "./teamSections";
import { RowGroup, SubViewSheet } from "./athleteUi";
import { useAthleteTeam } from "./useAthleteTeam";
import WellnessCheckin from "@/components/dashboard/team-optimization/WellnessCheckin";
import TeamCalendar from "@/components/dashboard/team-optimization/TeamCalendar";
import TeamErgLeaderboard from "@/components/dashboard/team-optimization/TeamErgLeaderboard";
import ErgAssignments from "@/components/dashboard/team-optimization/ErgAssignments";
import WorkoutHistory from "@/components/dashboard/team-optimization/WorkoutHistory";
import RaceSection from "@/components/dashboard/RaceSection";
import { RegattasSection } from "@/components/dashboard/regattas/RegattasSection";

/**
 * ATHLETE TEAM — the team around the athlete: today's wellness check-in
 * (seen by coaches), roster, the practice calendar, team results, regattas and
 * racing teammates head to head.
 */

type View = "calendar" | "leaderboard" | "assignments" | "onwater" | "regattas" | "race";

const TITLES: Record<View, string> = {
  calendar: "Practice calendar",
  leaderboard: "Team leaderboard",
  assignments: "Erg assignments and results",
  onwater: "On-water history",
  regattas: "Regattas",
  race: "Race teammates",
};

export default function TeamHubTab(props: AthleteTabProps) {
  const { userId, profile, teamId, teamName } = props;
  const tid = teamId as string;
  const name = teamName || "Team";
  const { teamMembers, boats } = useAthleteTeam(tid);
  const [view, setView] = useState<View | null>(null);

  const render = (v: View) => {
    switch (v) {
      case "calendar":
        return <TeamCalendar teamId={tid} teamName={name} teamMembers={teamMembers} isCoach={false} profile={profile} boats={boats} />;
      case "leaderboard":
        return <TeamErgLeaderboard teamId={tid} teamName={name} teamMembers={teamMembers} isCoach={false} profile={profile} />;
      case "assignments":
        return <ErgAssignments teamId={tid} teamMembers={teamMembers} isCoach={false} profile={profile} boats={boats} />;
      case "onwater":
        return <WorkoutHistory teamId={tid} teamMembers={teamMembers} isCoach={false} profile={profile} boats={boats} />;
      case "regattas":
        return (
          <div className="space-y-8">
            <RegattasCard teamId={tid} />
            <div className="border-t border-border pt-6">
              <RegattasSection profile={profile} isCoach={false} />
            </div>
          </div>
        );
      case "race":
        return <RaceSection />;
    }
  };

  return (
    <div className="space-y-6 pb-24">
      <section>
        <h2 className="label-caption mb-2 px-1">Wellness check-in</h2>
        <p className="mb-3 px-1 text-sm text-muted-foreground">Your coaches use this to plan the load for today's practice.</p>
        <WellnessCheckin teamId={tid} userId={userId} />
      </section>

      <section className="border-t border-border pt-5">
        <RosterCard teamId={tid} userId={userId} />
      </section>

      <RowGroup
        title="Practice"
        rows={[{ id: "calendar", label: "Practice calendar", detail: "Practices, races and team events" }]}
        onOpen={(id) => setView(id as View)}
      />

      <RowGroup
        title="Team results"
        rows={[
          { id: "leaderboard", label: "Team leaderboard" },
          { id: "assignments", label: "Erg assignments and results" },
          { id: "onwater", label: "On-water history" },
        ]}
        onOpen={(id) => setView(id as View)}
      />

      <RowGroup
        title="Racing"
        rows={[
          { id: "regattas", label: "Regattas", detail: "Schedule and results" },
          { id: "race", label: "Race teammates", detail: "Head to head on connected PM5s" },
        ]}
        onOpen={(id) => setView(id as View)}
      />

      <SubViewSheet open={view !== null} title={view ? TITLES[view] : ""} onClose={() => setView(null)}>
        {view && render(view)}
      </SubViewSheet>
    </div>
  );
}
