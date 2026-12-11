/**
 * Parent view: turns parent_overview's answer into one dated list.
 * Plain TypeScript, shared by the app and tests.
 */
import { formatMinutes, timeToMinutes } from "./time.ts";

export interface ParentAthlete {
  link_id: string;
  athlete_name: string;
  team_name: string;
  today: string;
  items: AgendaItem[];
}

export interface AgendaItem {
  date: string;
  /** "6:00 AM", or null when no time is set */
  time: string | null;
  kind: "practice" | "event" | "race" | "regatta";
  title: string;
  detail: string | null;
}

const isDate = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);
const str = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v.trim() : null);
const list = (v: unknown): Record<string, unknown>[] =>
  Array.isArray(v) ? v.filter((x): x is Record<string, unknown> => !!x && typeof x === "object") : [];

export function timeLabel(t: unknown): string | null {
  if (typeof t !== "string") return null;
  const m = timeToMinutes(t.slice(0, 5));
  return m === null ? null : formatMinutes(m);
}

export function seatText(seat: unknown): string | null {
  if (typeof seat !== "number") return null;
  return seat === 0 ? "Coxing" : `${seat} seat`;
}

/** parent_overview's JSON as athletes with a sorted agenda. Junk is skipped. */
export function parseParentOverview(json: unknown): ParentAthlete[] {
  return list(json).map((a) => {
    const items: AgendaItem[] = [];
    for (const p of list(a.practices)) {
      if (!isDate(p.date)) continue;
      items.push({
        date: p.date, time: timeLabel(p.start_time), kind: "practice",
        title: "Practice",
        detail: [str(p.boat), seatText(p.seat)].filter(Boolean).join(", ") || null,
      });
    }
    for (const e of list(a.events)) {
      if (!isDate(e.date)) continue;
      const end = timeLabel(e.end_time);
      items.push({
        date: e.date, time: timeLabel(e.start_time), kind: "event",
        title: str(e.title) ?? "Team event",
        detail: [end ? `until ${end}` : null, str(e.location)].filter(Boolean).join(", ") || null,
      });
    }
    for (const r of list(a.races)) {
      if (!isDate(r.date)) continue;
      items.push({
        date: r.date, time: null, kind: "race",
        title: str(r.name) ?? "Race",
        detail: [str(r.boat_class), seatText(r.seat)].filter(Boolean).join(", ") || null,
      });
    }
    for (const g of list(a.regattas)) {
      if (!isDate(g.date)) continue;
      const until = isDate(g.end_date) && g.end_date !== g.date ? `through ${g.end_date}` : null;
      items.push({
        date: g.date, time: null, kind: "regatta",
        title: str(g.name) ?? "Regatta",
        detail: [str(g.location), until].filter(Boolean).join(", ") || null,
      });
    }
    const order = { regatta: 0, race: 1, practice: 2, event: 3 } as const;
    items.sort((x, y) => x.date.localeCompare(y.date)
      || (x.time === null ? -1 : 0) - (y.time === null ? -1 : 0)
      || (toMin(x.time) - toMin(y.time))
      || order[x.kind] - order[y.kind]);
    return {
      link_id: String(a.link_id ?? ""),
      athlete_name: str(a.athlete_name) ?? "Your athlete",
      team_name: str(a.team_name) ?? "",
      today: isDate(a.today) ? a.today : "",
      items,
    };
  }).filter((a) => a.link_id);
}

function toMin(label: string | null): number {
  if (!label) return -1;
  const m = /^(\d{1,2}):(\d{2}) (AM|PM)$/.exec(label);
  if (!m) return -1;
  return ((Number(m[1]) % 12) + (m[3] === "PM" ? 12 : 0)) * 60 + Number(m[2]);
}

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "Today", "Tomorrow" or "Fri, Dec 12". Dates are plain calendar days. */
export function dayLabel(date: string, today: string): string {
  if (date === today) return "Today";
  const d = new Date(`${date}T12:00:00Z`);
  const t = new Date(`${today}T12:00:00Z`);
  if (Number.isNaN(d.getTime())) return date;
  if (!Number.isNaN(t.getTime()) && Math.round((d.getTime() - t.getTime()) / 86_400_000) === 1) return "Tomorrow";
  return `${DAYS[d.getUTCDay()]}, ${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}`;
}

/** Groups items by day, in order. */
export function byDay(items: AgendaItem[]): { date: string; items: AgendaItem[] }[] {
  const out: { date: string; items: AgendaItem[] }[] = [];
  for (const it of items) {
    const last = out[out.length - 1];
    if (last && last.date === it.date) last.items.push(it);
    else out.push({ date: it.date, items: [it] });
  }
  return out;
}

/** What a parent typed, as the 8 characters a code uses, or null. */
export function cleanParentCode(input: string): string | null {
  const c = input.toUpperCase().replace(/[^A-Z0-9]/g, "");
  return /^[A-HJ-NP-Z2-9]{8}$/.test(c) ? c : null;
}

export function parentCodeMessage(code: string | null | undefined): { text: string; ok: boolean } {
  switch (code) {
    case "linked": return { ok: true, text: "You're connected." };
    case "wrong_code": return { ok: false, text: "That code didn't match. Check it with the coach." };
    case "expired": return { ok: false, text: "That code has expired. Ask the coach for a new one." };
    case "used": return { ok: false, text: "That code was already used. Ask the coach for a new one." };
    case "own_athlete": return { ok: false, text: "That code is for a parent of yours, not for you." };
    case "too_many_tries": return { ok: false, text: "Too many tries. Wait 15 minutes and try again." };
    default: return { ok: false, text: "That didn't go through. Try again." };
  }
}

/** The note a coach can copy and send a parent themselves. */
export function parentInviteNote(parentName: string, athleteName: string, code: string, url: string, expires: string): string {
  const first = parentName.trim().split(/\s+/)[0] || "there";
  return `Hi ${first}, you can follow ${athleteName}'s practices and races on CrewSync. `
    + `Sign in or create an account at ${url}, then enter this code: ${code}. It works once and expires ${expires}.`;
}
