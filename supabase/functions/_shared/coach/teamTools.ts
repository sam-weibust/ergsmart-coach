/**
 * Make-up workouts, captains, team polls, PR shout-outs and the cox race
 * plan: the small pieces of logic the app screens share. Plain TypeScript,
 * tested in scripts/test/coach-tools.ts.
 */

const isDate = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);
const str = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v.trim() : null);

// ── Make-up workouts ────────────────────────────────────────────────────────

export type MakeupStatus = "owed" | "done" | "excused";
export interface Makeup {
  user_id: string;
  name: string;
  missed_date: string;
  title: string;
  detail: string;
  status: MakeupStatus;
  note: string | null;
}

/** team_makeups' answer, junk dropped, owed first then newest first. */
export function parseMakeups(raw: unknown): Makeup[] {
  if (!Array.isArray(raw)) return [];
  const order: Record<MakeupStatus, number> = { owed: 0, done: 1, excused: 2 };
  return raw.flatMap((r): Makeup[] => {
    if (!r || typeof r !== "object") return [];
    const o = r as Record<string, unknown>;
    const status = o.status === "done" || o.status === "excused" ? o.status : o.status === "owed" ? "owed" : null;
    if (!str(o.user_id) || !isDate(o.missed_date) || !status) return [];
    return [{
      user_id: o.user_id as string,
      name: str(o.name) ?? "Unnamed",
      missed_date: o.missed_date,
      title: str(o.title) ?? "Practice workout",
      detail: str(o.detail) ?? "",
      status,
      note: str(o.note),
    }];
  }).sort((a, b) => order[a.status] - order[b.status] || b.missed_date.localeCompare(a.missed_date) || a.name.localeCompare(b.name));
}

/** "Tue, Dec 9" */
export function shortDay(date: string): string {
  if (!isDate(date)) return date;
  return new Date(date + "T12:00:00Z").toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });
}

/** The coach's one-line count: "3 owed, 1 done". */
export function makeupCounts(list: Makeup[]): string {
  const owed = list.filter((m) => m.status === "owed").length;
  const done = list.filter((m) => m.status === "done").length;
  if (!owed && !done) return "Nobody owes a make-up";
  return [owed ? `${owed} owed` : null, done ? `${done} done` : null].filter(Boolean).join(", ");
}

export function makeupMessage(result: unknown): { text: string; ok: boolean } {
  switch (result) {
    case "done": return { text: "Marked done. Your coach can see it.", ok: true };
    case "excused": return { text: "Excused.", ok: true };
    case "cleared": return { text: "The excuse is taken back.", ok: true };
    case "not_owed": return { text: "That make-up isn't owed any more.", ok: false };
    default: return { text: "That didn't save. Try again.", ok: false };
  }
}

// ── Captains ────────────────────────────────────────────────────────────────

export function attendanceMessage(result: unknown, name: string, status: "present" | "absent"): { text: string; ok: boolean } {
  if (result === "marked") return { text: `${name} marked ${status === "present" ? "here" : "not here"}.`, ok: true };
  if (result === "not_on_team") return { text: `${name} isn't on this team any more.`, ok: false };
  return { text: "That didn't save. Try again.", ok: false };
}

// ── Team polls ──────────────────────────────────────────────────────────────

export interface PollVote { user_id: string; choice: number }
export interface PollTally {
  counts: number[];
  total: number;
  /** names of teammates who haven't voted, A to Z */
  waiting: string[];
  mine: number | null;
}

/** Clean the ask form: a question and 2 to 6 distinct, non-empty answers. */
export function cleanPoll(question: string, options: string[]): { question: string; options: string[] } | { error: string } {
  const q = question.trim().slice(0, 200);
  const seen = new Set<string>();
  const opts = options.map((o) => o.trim().slice(0, 80)).filter((o) => {
    const k = o.toLowerCase();
    if (!o || seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  if (!q) return { error: "Write a question first." };
  if (opts.length < 2) return { error: "Give at least two different answers." };
  if (opts.length > 6) return { error: "Six answers at most." };
  return { question: q, options: opts };
}

export function tallyPoll(
  options: unknown, votes: PollVote[], roster: { user_id: string; name: string }[], me: string | null,
): PollTally {
  const n = Array.isArray(options) ? options.length : 0;
  const counts = Array.from({ length: n }, () => 0);
  const voted = new Set<string>();
  let mine: number | null = null;
  for (const v of votes) {
    if (!Number.isInteger(v.choice) || v.choice < 0 || v.choice >= n || voted.has(v.user_id)) continue;
    counts[v.choice] += 1;
    voted.add(v.user_id);
    if (v.user_id === me) mine = v.choice;
  }
  const waiting = roster.filter((r) => !voted.has(r.user_id)).map((r) => r.name).sort((a, b) => a.localeCompare(b));
  return { counts, total: voted.size, waiting, mine };
}

export function pollIsOpen(closesAt: string | null | undefined, now = new Date()): boolean {
  if (!closesAt) return true;
  const t = Date.parse(closesAt);
  return Number.isNaN(t) || t > now.getTime();
}

export function voteMessage(result: unknown): { text: string; ok: boolean } {
  switch (result) {
    case "voted": return { text: "Vote saved.", ok: true };
    case "closed": return { text: "This poll is closed.", ok: false };
    case "bad_choice": return { text: "That answer isn't on the poll.", ok: false };
    case "not_on_team": return { text: "Only people on this team can vote.", ok: false };
    default: return { text: "Your vote didn't save. Try again.", ok: false };
  }
}

// ── Cox race plan ───────────────────────────────────────────────────────────

export interface RacePlan {
  start_plan: string | null;
  base_plan: string | null;
  moves: string | null;
  sprint_plan: string | null;
  notes: string | null;
}

export const RACE_PLAN_PARTS: { key: keyof RacePlan; label: string; hint: string; max: number }[] = [
  { key: "start_plan", label: "Start", hint: "3/4, 1/2, 3/4, full, then 15 high", max: 1000 },
  { key: "base_plan", label: "Settle and base pace", hint: "Where you settle and the rate to hold", max: 1000 },
  { key: "moves", label: "Moves and calls", hint: "Power 10s, landmarks, what to say", max: 2000 },
  { key: "sprint_plan", label: "Sprint", hint: "When to go and how to build", max: 1000 },
  { key: "notes", label: "Other notes", hint: "Steering, lane, anything else", max: 1000 },
];

export const emptyRacePlan = (): RacePlan => ({ start_plan: null, base_plan: null, moves: null, sprint_plan: null, notes: null });

export function hasRacePlan(p: Partial<RacePlan> | null | undefined): boolean {
  return !!p && RACE_PLAN_PARTS.some(({ key }) => !!str(p[key]));
}

/** The crew sees the plan on race day and the day before. */
export function raceIsSoon(raceDate: unknown, today: string): "today" | "tomorrow" | null {
  if (!isDate(raceDate) || !isDate(today)) return null;
  if (raceDate === today) return "today";
  const next = new Date(today + "T12:00:00Z");
  next.setUTCDate(next.getUTCDate() + 1);
  return next.toISOString().slice(0, 10) === raceDate ? "tomorrow" : null;
}

export function racePlanMessage(result: unknown): { text: string; ok: boolean } {
  switch (result) {
    case "saved": return { text: "Race plan saved. Your crew sees it on race day and the day before.", ok: true };
    case "not_allowed": return { text: "Only the cox of this boat or a coach can change the plan.", ok: false };
    case "no_lineup": return { text: "That race lineup was deleted.", ok: false };
    default: return { text: "The plan didn't save. Try again.", ok: false };
  }
}

/**
 * The seats to save for a race lineup. The lineup tool returns the cox
 * apart from the rowers; it is kept as seat 0 so the cox is in the lineup
 * and can write the race plan.
 */
export function seatsWithCox<T extends { seat_number?: number }>(
  seats: T[] | null | undefined, cox: { user_id?: string | null; name?: string | null } | null | undefined,
): (T | { seat_number: 0; user_id: string; name: string })[] {
  const rowers = (seats ?? []).filter((s) => s && s.seat_number !== 0);
  if (!cox?.user_id) return rowers;
  return [{ seat_number: 0, user_id: cox.user_id, name: str(cox.name) ?? "Cox" }, ...rowers];
}
