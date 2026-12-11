/**
 * Weekly coach summary: attendance, erg gains and who missed two or more
 * practices, for one Monday-to-Sunday week.
 *
 * Shared by the coach's "This week" card and the weekly-coach-summary edge
 * function (the Sunday recap). Imports only the shared helpers.
 */
import { addDays } from "./time.ts";
import { findNoShows, type LineupLike, type RosterMember } from "./noShow.ts";

export interface DatedRow { user_id: string; date: string; status?: string | null }

export interface ErgScoreRow {
  user_id: string;
  test_type: string | null;
  recorded_at: string; // YYYY-MM-DD
  time_seconds?: number | null;
  avg_split_seconds?: number | null;
  total_meters?: number | null;
}

export interface WeeklyInput {
  /** Monday of the week, YYYY-MM-DD */
  weekStart: string;
  /** Last day to count (today while the week is under way); defaults to Sunday */
  through?: string;
  roster: RosterMember[];
  /** Lineups with practice_date in the week (published or not) */
  lineups: (LineupLike & { practice_date: string | null; id?: string })[];
  checkIns: DatedRow[];
  /** RSVPs with the date of their lineup */
  rsvps?: DatedRow[];
  /** True when the athlete had a planned absence that day */
  isExcused?: (userId: string, date: string) => boolean;
  /** All of the team's scores up to the end of the week (older ones set the bar) */
  ergScores?: ErgScoreRow[];
}

export interface AthleteWeek {
  user_id: string;
  name: string;
  expected: number;
  attended: number;
  excused: number;
  missed: number;
}

export interface ErgGain {
  user_id: string;
  name: string;
  test_type: string;
  /** Seconds per 500 m faster, or meters further for timed tests */
  improvement: number;
  unit: "sec/500m" | "m";
  /** The new mark: split in seconds per 500 m, or meters */
  value: number;
}

export interface WeeklySummary {
  weekStart: string;
  weekEnd: string;
  practiceDates: string[];
  /** Check-ins over expected (excused days not counted), 0 to 1; null with no practices */
  attendanceRate: number | null;
  athletes: AthleteWeek[];
  missedTwoPlus: AthleteWeek[];
  ergGains: ErgGain[];
}

/** Monday of the week that contains `date`. */
export function mondayOf(date: string): string {
  const d = new Date(`${date}T12:00:00Z`);
  const dow = d.getUTCDay(); // 0 = Sunday
  return addDays(date, dow === 0 ? -6 : 1 - dow);
}

const HERE = new Set(["present", "late", "checked_in"]);

/** Practice days: any day with a published lineup or at least one check-in. */
export function practiceDays(input: Pick<WeeklyInput, "weekStart" | "through" | "lineups" | "checkIns">): string[] {
  const end = input.through ?? addDays(input.weekStart, 6);
  const inWeek = (d: string | null | undefined): d is string => !!d && d >= input.weekStart && d <= end;
  const days = new Set<string>();
  for (const l of input.lineups) if (l.published_at && inWeek(l.practice_date)) days.add(l.practice_date);
  for (const c of input.checkIns) if (inWeek(c.date) && HERE.has((c.status ?? "").toLowerCase())) days.add(c.date);
  return [...days].sort();
}

/** Lower split is better; for timed pieces (no split, no time) more meters is better. */
function mark(s: ErgScoreRow): { value: number; unit: "sec/500m" | "m" } | null {
  if (s.avg_split_seconds && s.avg_split_seconds > 0) return { value: Number(s.avg_split_seconds), unit: "sec/500m" };
  if (s.time_seconds && s.total_meters && s.total_meters > 0) {
    return { value: (Number(s.time_seconds) / Number(s.total_meters)) * 500, unit: "sec/500m" };
  }
  if (s.total_meters && s.total_meters > 0) return { value: Number(s.total_meters), unit: "m" };
  return null;
}

/** Athletes who beat their own earlier best on a test this week. First-ever scores don't count. */
export function ergGains(
  scores: ErgScoreRow[], weekStart: string, weekEnd: string, names: Map<string, string>,
): ErgGain[] {
  const groups = new Map<string, ErgScoreRow[]>();
  for (const s of scores) {
    if (!s.test_type || !s.recorded_at || s.recorded_at > weekEnd) continue;
    const k = `${s.user_id}|${s.test_type}`;
    groups.set(k, [...(groups.get(k) ?? []), s]);
  }
  const gains: ErgGain[] = [];
  for (const [k, rows] of groups) {
    const [userId, testType] = k.split("|");
    if (!names.has(userId)) continue;
    let priorBest: { value: number; unit: "sec/500m" | "m" } | null = null;
    let weekBest: { value: number; unit: "sec/500m" | "m" } | null = null;
    const better = (a: { value: number; unit: string }, b: { value: number; unit: string }) =>
      a.unit === "m" ? a.value > b.value : a.value < b.value;
    for (const r of rows) {
      const m = mark(r);
      if (!m) continue;
      if (r.recorded_at < weekStart) {
        if (!priorBest || (m.unit === priorBest.unit && better(m, priorBest))) priorBest = m;
      } else if (!weekBest || (m.unit === weekBest.unit && better(m, weekBest))) {
        weekBest = m;
      }
    }
    if (!priorBest || !weekBest || priorBest.unit !== weekBest.unit || !better(weekBest, priorBest)) continue;
    const improvement = Math.abs(priorBest.value - weekBest.value);
    gains.push({
      user_id: userId, name: names.get(userId)!, test_type: testType,
      improvement: Math.round(improvement * 10) / 10, unit: weekBest.unit, value: weekBest.value,
    });
  }
  return gains.sort((a, b) => b.improvement - a.improvement || a.name.localeCompare(b.name));
}

export function buildWeeklySummary(input: WeeklyInput): WeeklySummary {
  const weekEnd = addDays(input.weekStart, 6);
  const through = input.through && input.through < weekEnd ? input.through : weekEnd;
  const days = practiceDays({ ...input, through });
  const tally = new Map<string, AthleteWeek>();
  let expectedTotal = 0;
  let attendedTotal = 0;

  for (const day of days) {
    const lineups = input.lineups.filter((l) => l.practice_date === day);
    const excusedToday = input.isExcused
      ? input.roster.filter((m) => input.isExcused!(m.user_id, day)).map((m) => m.user_id)
      : [];
    const r = findNoShows({
      roster: input.roster,
      lineups,
      checkIns: input.checkIns.filter((c) => c.date === day),
      rsvps: (input.rsvps ?? []).filter((c) => c.date === day),
      excusedUserIds: excusedToday,
    });
    const bump = (m: RosterMember, field: "attended" | "excused" | "missed") => {
      const t = tally.get(m.user_id) ?? { user_id: m.user_id, name: m.name, expected: 0, attended: 0, excused: 0, missed: 0 };
      t[field] += 1;
      if (field !== "excused") t.expected += 1;
      tally.set(m.user_id, t);
    };
    r.checkedIn.forEach((m) => bump(m, "attended"));
    r.excused.forEach((m) => bump(m, "excused"));
    r.noShows.forEach((m) => bump(m, "missed"));
    expectedTotal += r.checkedIn.length + r.noShows.length;
    attendedTotal += r.checkedIn.length;
  }

  const athletes = [...tally.values()].sort((a, b) => b.missed - a.missed || a.name.localeCompare(b.name));
  const names = new Map(input.roster.map((m) => [m.user_id, m.name]));
  return {
    weekStart: input.weekStart,
    weekEnd,
    practiceDates: days,
    attendanceRate: expectedTotal > 0 ? attendedTotal / expectedTotal : null,
    athletes,
    missedTwoPlus: athletes.filter((a) => a.missed >= 2),
    ergGains: ergGains(input.ergScores ?? [], input.weekStart, weekEnd, names),
  };
}

/** 105.3 → "1:45.3" */
export function formatSplit(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, "0")}`;
}

/** "Dec 7" */
export function shortDate(date: string): string {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
}

/** Push text for the Sunday recap. */
export function weeklySummaryMessage(s: WeeklySummary, teamName: string): { title: string; body: string } {
  const title = `${teamName}: week of ${shortDate(s.weekStart)}`;
  if (s.practiceDates.length === 0) return { title, body: "No practices were logged this week." };
  const parts: string[] = [];
  const n = s.practiceDates.length;
  const practices = `${n} ${n === 1 ? "practice" : "practices"}`;
  parts.push(s.attendanceRate === null ? `${practices}.` : `${practices}, ${Math.round(s.attendanceRate * 100)}% attendance.`);
  if (s.ergGains.length) {
    const g = s.ergGains.length;
    parts.push(`${g} new erg ${g === 1 ? "best" : "bests"}.`);
  }
  if (s.missedTwoPlus.length) {
    const names = s.missedTwoPlus.slice(0, 3).map((a) => a.name);
    const more = s.missedTwoPlus.length - names.length;
    parts.push(`Missed 2 or more: ${names.join(", ")}${more > 0 ? ` and ${more} more` : ""}.`);
  } else {
    parts.push("Nobody missed more than one practice.");
  }
  return { title, body: parts.join(" ") };
}
