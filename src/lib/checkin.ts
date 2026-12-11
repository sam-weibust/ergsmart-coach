/**
 * Boathouse check-in: the pure parts the check-in screen and the athlete's
 * code box share. The database functions in
 * supabase/migrations/20261214000000_boathouse_checkin.sql do the checking.
 */

export type CheckInResult = "checked_in" | "already" | "wrong_code" | "too_many_tries" | "not_on_team";

export type TileState = "in" | "coming" | "away" | "cant" | "out";

export interface CheckInTile {
  user_id: string;
  name: string;
  initials: string;
  state: TileState;
  /** a short line under the name, like "College visit" */
  note?: string;
}

interface Member {
  user_id: string;
  profile?: { full_name?: string | null; username?: string | null; role?: string | null } | null;
  role?: string | null;
}

interface AttendanceRow { user_id: string; status: string; arrived_at?: string | null }

export function displayName(m: Member): string {
  return m.profile?.full_name?.trim() || m.profile?.username?.trim() || "Unnamed";
}

export function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  const first = parts[0][0] ?? "";
  const last = parts.length > 1 ? parts[parts.length - 1][0] ?? "" : "";
  return (first + last).toUpperCase();
}

/**
 * One tile per athlete and cox on the roster, coaches left out, sorted by
 * name. Only an arrival at the boathouse counts as in; "I'll be there" in the
 * app is "coming". An arrival beats a planned absence or "can't make it".
 */
export function checkInTiles(
  members: Member[],
  attendance: AttendanceRow[],
  away: Map<string, string> = new Map(),
): CheckInTile[] {
  const rows = new Map(attendance.map((a) => [a.user_id, a]));
  const seen = new Set<string>();
  const tiles: CheckInTile[] = [];
  for (const m of members) {
    if (!m?.user_id || seen.has(m.user_id)) continue;
    const role = (m.profile?.role ?? m.role ?? "").toLowerCase();
    if (role === "coach" || role === "organizer") continue;
    seen.add(m.user_id);
    const name = displayName(m);
    const row = rows.get(m.user_id);
    let state: TileState = "out";
    let note: string | undefined;
    if (row?.arrived_at) state = "in";
    else if (away.has(m.user_id)) { state = "away"; note = away.get(m.user_id); }
    else if (row?.status === "absent") { state = "cant"; note = "Said they can't make it"; }
    else if (row?.status === "present") { state = "coming"; note = "Said they're coming"; }
    tiles.push({ user_id: m.user_id, name, initials: initialsOf(name), state, note });
  }
  return tiles.sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" }));
}

/** Filter by any word of the name starting with what was typed. */
export function filterTiles(tiles: CheckInTile[], query: string): CheckInTile[] {
  const q = query.trim().toLowerCase();
  if (!q) return tiles;
  return tiles.filter((t) => t.name.toLowerCase().split(/\s+/).some((w) => w.startsWith(q)) || t.name.toLowerCase().startsWith(q));
}

export function countIn(tiles: CheckInTile[]): { in: number; total: number } {
  const expected = tiles.filter((t) => t.state !== "away" && t.state !== "cant");
  return { in: expected.filter((t) => t.state === "in").length, total: expected.length };
}

/** Digits only, exactly four, or null. */
export function cleanCode(input: string): string | null {
  const d = (input ?? "").replace(/\D/g, "");
  return d.length === 4 ? d : null;
}

export function secondsLeft(expiresAt: string | null | undefined, now: Date = new Date()): number {
  if (!expiresAt) return 0;
  const t = Date.parse(expiresAt);
  if (Number.isNaN(t)) return 0;
  return Math.max(0, Math.ceil((t - now.getTime()) / 1000));
}

export function resultMessage(r: string | null | undefined, name?: string): { text: string; ok: boolean } {
  switch (r as CheckInResult) {
    case "checked_in": return { text: name ? `${name} is checked in.` : "You're checked in.", ok: true };
    case "already": return { text: name ? `${name} was already checked in.` : "You were already checked in.", ok: true };
    case "wrong_code": return { text: "That code didn't match. Check the screen at the boathouse and try again.", ok: false };
    case "too_many_tries": return { text: "Too many wrong codes. Wait ten minutes, or tap your name on the screen.", ok: false };
    case "not_on_team": return { text: name ? `${name} isn't on this team.` : "You're not on this team.", ok: false };
    default: return { text: "Check-in didn't go through. Try again.", ok: false };
  }
}
