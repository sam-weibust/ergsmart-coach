/**
 * Planned absences: days an athlete says ahead of time they'll miss (exams,
 * college visits, family). Coaches see them while building lineups, and they
 * count as excused in the no-show alert and the weekly summary.
 *
 * Shared by the app and the edge functions. No runtime imports.
 */

export const ABSENCE_REASONS = [
  { value: "exam", label: "Exam or school" },
  { value: "college_visit", label: "College visit" },
  { value: "family", label: "Family" },
  { value: "travel", label: "Travel" },
  { value: "other", label: "Other" },
] as const;

export type AbsenceReason = typeof ABSENCE_REASONS[number]["value"];

export interface PlannedAbsence {
  id?: string;
  user_id: string;
  start_date: string;
  end_date: string;
  reason?: string | null;
  note?: string | null;
}

/** Longest single absence an athlete can enter. */
export const MAX_ABSENCE_DAYS = 60;

export function reasonLabel(reason: string | null | undefined): string {
  return ABSENCE_REASONS.find((r) => r.value === reason)?.label ?? "Away";
}

export function covers(a: PlannedAbsence, date: string): boolean {
  return a.start_date <= date && date <= a.end_date;
}

/** Athletes away on `date`. */
export function excusedOn(absences: PlannedAbsence[], date: string): Set<string> {
  return new Set(absences.filter((a) => covers(a, date)).map((a) => a.user_id));
}

/** user_id → short label ("College visit") for everyone away on `date`. */
export function awayLabels(absences: PlannedAbsence[], date: string): Map<string, string> {
  const out = new Map<string, string>();
  for (const a of absences) if (covers(a, date) && !out.has(a.user_id)) out.set(a.user_id, reasonLabel(a.reason));
  return out;
}

/** A callback for the weekly summary. */
export function excusedChecker(absences: PlannedAbsence[]): (userId: string, date: string) => boolean {
  return (userId, date) => absences.some((a) => a.user_id === userId && covers(a, date));
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;

function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86_400_000);
}

/** Returns a sentence to show the athlete, or null when the entry is fine. */
export function validateAbsence(
  entry: { start_date: string; end_date: string; reason?: string | null; note?: string | null }, today: string,
): string | null {
  if (!DATE.test(entry.start_date) || !DATE.test(entry.end_date)) return "Pick the first and last day you'll miss.";
  if (entry.end_date < entry.start_date) return "The last day can't be before the first day.";
  if (entry.end_date < today) return "Those days have already passed.";
  if (daysBetween(entry.start_date, entry.end_date) + 1 > MAX_ABSENCE_DAYS) {
    return `Keep it to ${MAX_ABSENCE_DAYS} days or fewer, and talk to your coach about longer breaks.`;
  }
  if (entry.reason && !ABSENCE_REASONS.some((r) => r.value === entry.reason)) return "Pick a reason from the list.";
  if (entry.note && entry.note.length > 200) return "Keep the note under 200 characters.";
  return null;
}

/** "Dec 14" or "Dec 14 to 16" or "Dec 30 to Jan 2" */
export function formatRange(start: string, end: string): string {
  const fmt = (d: string, opts: Intl.DateTimeFormatOptions) => {
    const [y, m, day] = d.split("-").map(Number);
    return new Date(Date.UTC(y, m - 1, day)).toLocaleDateString("en-US", { ...opts, timeZone: "UTC" });
  };
  if (start === end) return fmt(start, { month: "short", day: "numeric" });
  const sameMonth = start.slice(0, 7) === end.slice(0, 7);
  return `${fmt(start, { month: "short", day: "numeric" })} to ${fmt(end, sameMonth ? { day: "numeric" } : { month: "short", day: "numeric" })}`;
}
