/**
 * Team calendar subscription: builds the iCalendar (.ics) feed that phones
 * subscribe to (webcal://…). Calendar apps re-fetch it on their own, so
 * changes in CrewSync show up without anyone re-importing.
 *
 * Shared by the team-calendar-feed edge function and the tests. Imports only
 * the time helpers.
 */
import { addDays, localClock, safeTimeZone, timeToMinutes } from "./time.ts";

export interface FeedTeamEvent {
  id: string;
  title: string | null;
  event_type?: string | null;
  date: string;
  start_time?: string | null;
  end_time?: string | null;
  location?: string | null;
  description?: string | null;
  visible_to?: { type?: string } | null;
  is_recurring?: boolean | null;
  recurrence_rule?: string | null;
  updated_at?: string | null;
}

export interface FeedLineup {
  practice_date: string | null;
  practice_start_time?: string | null;
  published_at?: string | null;
  name?: string | null;
  boat_class?: string | null;
}

export interface TeamFeedInput {
  teamId: string;
  teamName: string;
  timeZone?: string | null;
  events: FeedTeamEvent[];
  lineups: FeedLineup[];
  now: Date;
  /** Where people manage things; added to every event's description */
  appUrl?: string;
}

export const PRACTICE_MINUTES = 90;

/** Escape a TEXT value (RFC 5545 §3.3.11). */
export function escapeText(s: string): string {
  return s
    .replace(/\\/g, "\\\\")
    .replace(/\r?\n/g, "\\n")
    .replace(/,/g, "\\,")
    .replace(/;/g, "\;");
}

/** Fold a content line at 75 octets (RFC 5545 §3.1), never splitting a character. */
export function foldLine(line: string): string {
  const enc = new TextEncoder();
  if (enc.encode(line).length <= 75) return line;
  const out: string[] = [];
  let cur = "";
  let curBytes = 0;
  for (const ch of line) {
    const b = enc.encode(ch).length;
    const limit = out.length === 0 ? 75 : 74; // continuation lines start with a space
    if (curBytes + b > limit) {
      out.push(cur);
      cur = "";
      curBytes = 0;
    }
    cur += ch;
    curBytes += b;
  }
  out.push(cur);
  return out.join("\r\n ");
}

/** The UTC instant at which the wall clock in `timeZone` reads date + minutes. */
export function zonedToUtc(date: string, minutes: number, timeZone: string): Date {
  const [y, mo, d] = date.split("-").map(Number);
  const target = Date.UTC(y, mo - 1, d, Math.floor(minutes / 60), minutes % 60);
  let guess = target;
  // Two passes settle the offset, including across a DST change.
  for (let i = 0; i < 2; i++) {
    const seen = localClock(new Date(guess), timeZone);
    const [sy, sm, sd] = seen.date.split("-").map(Number);
    const seenMs = Date.UTC(sy, sm - 1, sd, Math.floor(seen.minutes / 60), seen.minutes % 60);
    guess += target - seenMs;
  }
  return new Date(guess);
}

const stamp = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
const dateValue = (date: string) => date.replace(/-/g, "");

/** Only simple, known recurrence rules pass through to calendars. */
export function safeRRule(rule: string | null | undefined): string | null {
  if (!rule) return null;
  const r = rule.trim().toUpperCase();
  return /^FREQ=(DAILY|WEEKLY|MONTHLY)(;(INTERVAL=\d{1,2}|COUNT=\d{1,3}|UNTIL=\d{8}(T\d{6}Z)?|BYDAY=(MO|TU|WE|TH|FR|SA|SU)(,(MO|TU|WE|TH|FR|SA|SU))*))*$/.test(r)
    ? r
    : null;
}

interface VEvent {
  uid: string;
  summary: string;
  date: string;
  startMinutes: number | null;
  endMinutes: number | null;
  location?: string | null;
  description?: string | null;
  rrule?: string | null;
  categories?: string;
}

function renderEvent(e: VEvent, tz: string, dtstamp: string): string[] {
  const lines = ["BEGIN:VEVENT", `UID:${e.uid}`, `DTSTAMP:${dtstamp}`];
  if (e.startMinutes === null) {
    lines.push(`DTSTART;VALUE=DATE:${dateValue(e.date)}`, `DTEND;VALUE=DATE:${dateValue(addDays(e.date, 1))}`);
  } else {
    let end = e.endMinutes ?? e.startMinutes + 60;
    let endDate = e.date;
    if (end <= e.startMinutes) { endDate = addDays(e.date, 1); } // runs past midnight
    lines.push(
      `DTSTART:${stamp(zonedToUtc(e.date, e.startMinutes, tz))}`,
      `DTEND:${stamp(zonedToUtc(endDate, end % 1440, tz))}`,
    );
  }
  lines.push(`SUMMARY:${escapeText(e.summary)}`);
  if (e.location) lines.push(`LOCATION:${escapeText(e.location)}`);
  if (e.description) lines.push(`DESCRIPTION:${escapeText(e.description)}`);
  if (e.categories) lines.push(`CATEGORIES:${escapeText(e.categories)}`);
  if (e.rrule) lines.push(`RRULE:${e.rrule}`);
  lines.push("END:VEVENT");
  return lines;
}

/** One "Practice" per date that has a published lineup. */
export function practicesFromLineups(lineups: FeedLineup[]): { date: string; startMinutes: number | null; boats: string[] }[] {
  const byDate = new Map<string, { start: number | null; boats: string[] }>();
  for (const l of lineups) {
    if (!l.published_at || !l.practice_date) continue;
    const cur = byDate.get(l.practice_date) ?? { start: null, boats: [] };
    const m = timeToMinutes(l.practice_start_time ?? null);
    if (m !== null && (cur.start === null || m < cur.start)) cur.start = m;
    const label = [l.name, l.boat_class].filter(Boolean).join(" ");
    if (label && !cur.boats.includes(label)) cur.boats.push(label);
    byDate.set(l.practice_date, cur);
  }
  return [...byDate.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, v]) => ({ date, startMinutes: v.start, boats: v.boats }));
}

export function buildTeamCalendar(input: TeamFeedInput): string {
  const tz = safeTimeZone(input.timeZone);
  const dtstamp = stamp(input.now);
  const footer = input.appUrl ? `Details in CrewSync: ${input.appUrl}` : "Details in CrewSync";
  const events: VEvent[] = [];

  for (const ev of input.events) {
    if (ev.visible_to?.type === "coaches_only") continue;
    const start = timeToMinutes(ev.start_time ?? null);
    const end = timeToMinutes(ev.end_time ?? null);
    events.push({
      uid: `event-${ev.id}@crewsync`,
      summary: ev.title?.trim() || "Team event",
      date: ev.date,
      startMinutes: start,
      endMinutes: start === null ? null : end,
      location: ev.location,
      description: [ev.description?.trim(), footer].filter(Boolean).join("\n\n"),
      rrule: ev.is_recurring ? safeRRule(ev.recurrence_rule) : null,
      categories: ev.event_type ?? undefined,
    });
  }

  for (const p of practicesFromLineups(input.lineups)) {
    events.push({
      uid: `practice-${input.teamId}-${p.date}@crewsync`,
      summary: "Practice",
      date: p.date,
      startMinutes: p.startMinutes,
      endMinutes: p.startMinutes === null ? null : p.startMinutes + PRACTICE_MINUTES,
      description: [p.boats.length ? `Boats: ${p.boats.join(", ")}` : null, footer].filter(Boolean).join("\n\n"),
      categories: "practice",
    });
  }

  events.sort((a, b) => a.date.localeCompare(b.date) || (a.startMinutes ?? -1) - (b.startMinutes ?? -1));

  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//CrewSync//Team Calendar//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${escapeText(`${input.teamName} (CrewSync)`)}`,
    `X-WR-TIMEZONE:${tz}`,
    "REFRESH-INTERVAL;VALUE=DURATION:PT1H",
    "X-PUBLISHED-TTL:PT1H",
    ...events.flatMap((e) => renderEvent(e, tz, dtstamp)),
    "END:VCALENDAR",
  ];
  return lines.map(foldLine).join("\r\n") + "\r\n";
}

/** Feed tokens are 64 lowercase hex characters. */
export function isFeedToken(token: string | null | undefined): token is string {
  return !!token && /^[0-9a-f]{64}$/.test(token);
}

/** webcal:// for one-tap subscribe on iPhone and Mac; https for Google Calendar's "From URL". */
export function feedUrls(functionsBase: string, token: string): { https: string; webcal: string } {
  const https = `${functionsBase.replace(/\/$/, "")}/functions/v1/team-calendar-feed?token=${token}`;
  return { https, webcal: https.replace(/^https?:\/\//, "webcal://") };
}
