/**
 * Weekly parent email: which teams send this hour, and an athlete's practice
 * count for the week. Pure, so the edge function and the tests share it.
 */
import { addDays } from "./time.ts";
import { practiceDays } from "./weeklySummary.ts";

export const SEND_DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"] as const;
export const DEFAULT_SEND_DAY = "Sunday";
export const DEFAULT_SEND_HOUR = 18;

export interface ParentEmailSetting {
  send_day?: string | null;
  send_hour?: number | null;
}

/** A team sends when the local weekday and hour match its settings. */
export function isSendTime(setting: ParentEmailSetting, now: { weekday: string; hour: number }): boolean {
  const day = SEND_DAYS.includes((setting.send_day ?? "") as any) ? setting.send_day! : DEFAULT_SEND_DAY;
  const hour = Number.isInteger(setting.send_hour) && setting.send_hour! >= 0 && setting.send_hour! <= 23
    ? setting.send_hour!
    : DEFAULT_SEND_HOUR;
  return day === now.weekday && hour === now.hour;
}

/** Monday to Sunday around a local date. Sunday belongs to the week that ends that day. */
export function weekAround(date: string, weekday: string): { start: string; end: string } {
  const idx = SEND_DAYS.indexOf(weekday as any);
  const sinceMonday = ((idx < 0 ? 0 : idx) + 6) % 7;
  const start = addDays(date, -sinceMonday);
  return { start, end: addDays(start, 6) };
}

export interface PracticeCountInput {
  athleteId: string;
  weekStart: string;
  /** Last day to count, usually today: practices later in the week haven't happened. */
  through: string;
  lineups: { practice_date: string | null; published_at: string | null }[];
  /** Every check-in on the team that week, not just this athlete's. */
  checkIns: { user_id: string; date: string; status: string | null }[];
  /** Days the athlete told the coach they'd miss. */
  excusedDates?: Set<string>;
}

const HERE = new Set(["present", "late", "checked_in"]);

/**
 * Practices the athlete attended out of practices the team held. A practice
 * day is a published lineup or any teammate checking in. Days the athlete was
 * excused don't count against them.
 */
export function weekPracticeCount(input: PracticeCountInput): { attended: number; total: number; excused: number } {
  const days = practiceDays({
    weekStart: input.weekStart,
    through: input.through,
    lineups: input.lineups as any,
    checkIns: input.checkIns as any,
  });
  const mine = new Set(
    input.checkIns
      .filter((c) => c.user_id === input.athleteId && HERE.has((c.status ?? "").toLowerCase()))
      .map((c) => c.date),
  );
  let attended = 0;
  let excused = 0;
  for (const d of days) {
    if (mine.has(d)) attended++;
    else if (input.excusedDates?.has(d)) excused++;
  }
  return { attended, total: days.length - excused, excused };
}

/** What the Practices box in the email shows. */
export function practiceLabel(count: { attended: number; total: number }): string {
  return count.total > 0 ? `${count.attended}/${count.total}` : "No practices";
}
