/**
 * Time helpers shared by the app (Vite) and the edge functions (Deno).
 * Plain TypeScript with no runtime imports, so both can load this file.
 *
 * Practice times in CrewSync are stored as wall-clock times with no zone
 * (boat_lineups.practice_start_time, team_events.start_time), so every
 * comparison is done in the team's own time zone.
 */

export const DEFAULT_TEAM_TIME_ZONE = "America/New_York";

export interface LocalClock {
  /** YYYY-MM-DD in the team's zone */
  date: string;
  /** Minutes since local midnight */
  minutes: number;
  /** 0 = Sunday … 6 = Saturday */
  weekday: number;
}

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function safeTimeZone(tz: string | null | undefined): string {
  if (!tz) return DEFAULT_TEAM_TIME_ZONE;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return tz;
  } catch {
    return DEFAULT_TEAM_TIME_ZONE;
  }
}

/** What the clock on the wall says in `timeZone` at instant `now`. */
export function localClock(now: Date, timeZone?: string | null): LocalClock {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: safeTimeZone(timeZone),
    year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", weekday: "short", hourCycle: "h23",
  }).formatToParts(now);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  const hour = Number(get("hour")) % 24;
  return {
    date: `${get("year")}-${get("month")}-${get("day")}`,
    minutes: hour * 60 + Number(get("minute")),
    weekday: WEEKDAYS.indexOf(get("weekday")),
  };
}

/** "06:30" or "06:30:00" → 390. Returns null for anything unparseable. */
export function timeToMinutes(t: string | null | undefined): number | null {
  if (!t) return null;
  const m = /^(\d{1,2}):(\d{2})/.exec(t.trim());
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h > 23 || min > 59) return null;
  return h * 60 + min;
}

/** 390 → "6:30 AM" */
export function formatMinutes(total: number): string {
  const h = Math.floor(total / 60) % 24;
  const m = total % 60;
  const suffix = h < 12 ? "AM" : "PM";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, "0")} ${suffix}`;
}

/** Adds whole days to a YYYY-MM-DD date. */
export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
