export type TourRole = "athlete" | "coach" | "coxswain";

/** Athlete/coxswain bottom-bar tab ids. Bottom bar buttons carry data-tour-id="tour-tab-<id>". */
export type TourTabId = "today" | "plan" | "team" | "settings";

export interface TourStep {
  id: string;
  targetId: string; // matches data-tour-id attribute
  title: string;
  description: string;
  navTo?: { section: string; sub?: string }; // navigate to this section to show element
}

const tabTarget = (id: TourTabId) => `tour-tab-${id}`;

export const ATHLETE_TOUR: TourStep[] = [
  {
    id: "today",
    targetId: tabTarget("today"),
    title: "Today",
    description: "Start here every day. See practice and your attendance, your seat in today's lineup, the workout your coach assigned, and messages from your team.",
    navTo: { section: "today" },
  },
  {
    id: "plan",
    targetId: tabTarget("plan"),
    title: "Plan",
    description: "Your coach's training plan for the team, session by session, so you always know what's coming this week.",
    navTo: { section: "plan" },
  },
  {
    id: "team",
    targetId: tabTarget("team"),
    title: "Team",
    description: "Your roster, team calendar, regattas and team results. Do your wellness check-in here and race your teammates head to head on the erg.",
    navTo: { section: "team" },
  },
  {
    id: "settings",
    targetId: tabTarget("settings"),
    title: "Settings",
    description: "Manage your profile, notifications and your Concept2 logbook connection so your erg results reach your coach.",
    navTo: { section: "settings" },
  },
];

export const COXSWAIN_TOUR: TourStep[] = [
  {
    id: "today",
    targetId: tabTarget("today"),
    title: "Today",
    description: "See who is confirmed for practice, your boat's lineup and today's workout. Log practice results for your crew right after you get off the water.",
    navTo: { section: "today" },
  },
  {
    id: "plan",
    targetId: tabTarget("plan"),
    title: "Plan",
    description: "Your coach's training plan, so you know the pieces and rates before you call them.",
    navTo: { section: "plan" },
  },
  {
    id: "team",
    targetId: tabTarget("team"),
    title: "Team",
    description: "Roster, team calendar, regattas and team results, all in one place for your crew.",
    navTo: { section: "team" },
  },
  {
    id: "settings",
    targetId: tabTarget("settings"),
    title: "Settings",
    description: "Update your profile and choose which team notifications you get.",
    navTo: { section: "settings" },
  },
];

// Coaches use the coach app (/teams/today), which has no tour targets of its own.
// These steps render as centred cards; they never navigate.
export const COACH_TOUR: TourStep[] = [
  {
    id: "today",
    targetId: "tour-coach-today",
    title: "Your Team's Day",
    description: "Today shows practice, attendance responses, lineups and the workout for your whole squad on one screen.",
  },
  {
    id: "lineups",
    targetId: "tour-coach-lineups",
    title: "Lineups and Assignments",
    description: "Build and publish lineups, assign erg workouts with targets for each athlete, and watch results come in from the team.",
  },
  {
    id: "plan",
    targetId: "tour-coach-plan",
    title: "Your Training Plan",
    description: "Build your season plan or import the one you already use. Your athletes see it on their Plan tab.",
  },
  {
    id: "team",
    targetId: "tour-coach-team",
    title: "Run Your Program",
    description: "Roster, calendar, regattas, team board and branding. Share your join code so every athlete lands on the same team.",
  },
];

export function getTourForRole(role: string | null): { tourId: TourRole; steps: TourStep[] } {
  if (role === "coach" || role === "head_coach") return { tourId: "coach", steps: COACH_TOUR };
  if (role === "coxswain") return { tourId: "coxswain", steps: COXSWAIN_TOUR };
  return { tourId: "athlete", steps: ATHLETE_TOUR };
}
