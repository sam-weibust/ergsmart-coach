import { WorkoutPlanSection } from "@/components/dashboard/WorkoutPlanSection";
import type { AthleteTabProps } from "./types";

/**
 * ATHLETE PLAN — the team plan from the coach first, then My Plan, where an
 * athlete on a team can generate a personal plan. Both render with the same
 * calendar / week list / .ics export (WorkoutPlanSection).
 */
export default function PlanTab(_props: AthleteTabProps) {
  return (
    <div className="divide-y divide-border pb-24">
      <section className="pb-6">
        <h2 className="label-caption mb-3">Team plan</h2>
        <WorkoutPlanSection scope="team" />
      </section>
      <section className="pt-6">
        <h2 className="label-caption mb-3">My plan</h2>
        <WorkoutPlanSection scope="personal" />
      </section>
    </div>
  );
}
