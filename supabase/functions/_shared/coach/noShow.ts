/**
 * No-show alert: once practice has started, which athletes the coach
 * expected and still hasn't heard from.
 *
 * Shared by CoachTodayView (in-app panel) and the practice-no-show-alert
 * edge function (the one push to coaches). No runtime imports.
 */

export interface RosterMember {
  user_id: string;
  name: string;
  /** profiles.role; coaches are never counted as no-shows */
  role?: string | null;
}

export interface LineupLike {
  practice_start_time?: string | null;
  published_at?: string | null;
  seats?: unknown;
}

export interface NoShowInput {
  roster: RosterMember[];
  /** Today's lineups. Published ones with seats narrow who is expected. */
  lineups?: LineupLike[];
  /**
   * attendance rows for today: { user_id, status, arrived_at }. "I'll be
   * there" in the app writes status "present" with no arrived_at. Once anyone
   * checks in at the boathouse that day, only arrivals count as here.
   */
  checkIns?: { user_id: string; status?: string | null; arrived_at?: string | null }[];
  /** practice_attendance RSVPs for today's lineups: { user_id, status } */
  rsvps?: { user_id: string; status?: string | null }[];
  /** Athletes with a planned absence covering today */
  excusedUserIds?: Iterable<string>;
}

export interface NoShowResult {
  expected: RosterMember[];
  noShows: RosterMember[];
  /** Expected athletes who said ahead of time they would not be there */
  excused: RosterMember[];
  checkedIn: RosterMember[];
}

/** attendance.status values that mean the athlete is at practice */
const HERE = new Set(["present", "late", "checked_in"]);
/** attendance / RSVP values that mean the coach already knows they're out */
const KNOWN_OUT = new Set(["absent", "excused", "no", "sick", "injured"]);

const COACH_ROLES = new Set(["coach", "head_coach", "assistant_coach"]);

function seatUserIds(seats: unknown): string[] {
  if (!Array.isArray(seats)) return [];
  return seats
    .map((s: any) => (s && typeof s.user_id === "string" ? s.user_id : null))
    .filter((id): id is string => !!id);
}

/**
 * Expected athletes: everyone seated in a published lineup for today, or the
 * whole athlete roster when nothing is published. Coaches are never expected.
 */
export function expectedAthletes(roster: RosterMember[], lineups: LineupLike[] = []): RosterMember[] {
  const athletes = roster.filter((m) => m.user_id && !COACH_ROLES.has((m.role ?? "").toLowerCase()));
  const seated = new Set(
    lineups.filter((l) => l.published_at).flatMap((l) => seatUserIds(l.seats)),
  );
  if (seated.size === 0) return athletes;
  return athletes.filter((m) => seated.has(m.user_id));
}

export function findNoShows(input: NoShowInput): NoShowResult {
  const expected = expectedAthletes(input.roster, input.lineups);
  const here = new Set<string>();
  const out = new Set<string>(input.excusedUserIds ?? []);
  const usesBoathouse = usesBoathouseCheckIn(input.checkIns);
  for (const c of input.checkIns ?? []) {
    const s = (c.status ?? "").toLowerCase();
    if (usesBoathouse ? !!c.arrived_at : HERE.has(s)) here.add(c.user_id);
    else if (KNOWN_OUT.has(s)) out.add(c.user_id);
  }
  for (const r of input.rsvps ?? []) {
    if (KNOWN_OUT.has((r.status ?? "").toLowerCase())) out.add(r.user_id);
  }
  const byName = (a: RosterMember, b: RosterMember) => a.name.localeCompare(b.name);
  return {
    expected,
    checkedIn: expected.filter((m) => here.has(m.user_id)).sort(byName),
    // Checking in beats a "can't make it" sent earlier: they showed up.
    excused: expected.filter((m) => !here.has(m.user_id) && out.has(m.user_id)).sort(byName),
    noShows: expected.filter((m) => !here.has(m.user_id) && !out.has(m.user_id)).sort(byName),
  };
}

/** True once anyone on the team has checked in at the boathouse today. */
export function usesBoathouseCheckIn(checkIns: { arrived_at?: string | null }[] = []): boolean {
  return checkIns.some((c) => !!c.arrived_at);
}

/** Earliest start time (minutes after midnight) among today's lineups. */
export function practiceStartMinutes(
  lineups: LineupLike[] = [],
  toMinutes: (t: string | null | undefined) => number | null,
): number | null {
  let best: number | null = null;
  for (const l of lineups) {
    if (!l.published_at) continue;
    const m = toMinutes(l.practice_start_time ?? null);
    if (m !== null && (best === null || m < best)) best = m;
  }
  return best;
}

/** Minutes after the start before the alert goes out. */
export const NO_SHOW_GRACE_MINUTES = 5;
/** After this long, a missed run does not send a late alert. */
export const NO_SHOW_WINDOW_MINUTES = 45;

/** True while the alert should be shown or sent for a practice. */
export function isNoShowWindow(
  startMinutes: number | null,
  nowMinutes: number,
  grace = NO_SHOW_GRACE_MINUTES,
  window = NO_SHOW_WINDOW_MINUTES,
): boolean {
  if (startMinutes === null) return false;
  const since = nowMinutes - startMinutes;
  return since >= grace && since <= window;
}

/** True once practice has started (the in-app panel stays up all day). */
export function practiceHasStarted(startMinutes: number | null, nowMinutes: number, grace = NO_SHOW_GRACE_MINUTES): boolean {
  return startMinutes !== null && nowMinutes - startMinutes >= grace;
}

/** Push text for the coach. Names past `maxNames` are counted, not listed. */
export function noShowMessage(noShows: RosterMember[], teamName: string, maxNames = 4): { title: string; body: string } {
  const n = noShows.length;
  const title = n === 1 ? `1 athlete hasn't checked in` : `${n} athletes haven't checked in`;
  const names = noShows.slice(0, maxNames).map((m) => m.name);
  const rest = n - names.length;
  const list = rest > 0 ? `${names.join(", ")} and ${rest} more` : joinNames(names);
  return { title: `${teamName}: ${title}`, body: `${list}. Tap to message them.` };
}

function joinNames(names: string[]): string {
  if (names.length <= 1) return names.join("");
  if (names.length === 2) return `${names[0]} and ${names[1]}`;
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}
