/**
 * Seat swap: who can sub into a seat an athlete gave up.
 * Plain TypeScript, shared by the app and tests.
 */

export interface SwapMember {
  user_id: string;
  name: string;
  /** athlete, coxswain or coach */
  role?: string | null;
  is_coxswain?: boolean | null;
}

export interface SwapLineup { id: string; seats?: unknown }

export interface SwapAttendance { user_id: string; status?: string | null; arrived_at?: string | null }

export interface SubCandidate { user_id: string; name: string; why: string; rank: number }

export function seatsOf(seats: unknown): { seat_number: number; user_id: string; name?: string }[] {
  if (!Array.isArray(seats)) return [];
  return seats.filter((s): s is { seat_number: number; user_id: string; name?: string } =>
    !!s && typeof s === "object" && typeof (s as { user_id?: unknown }).user_id === "string"
    && typeof (s as { seat_number?: unknown }).seat_number === "number");
}

/** The seat a user holds in a lineup, or null. */
export function seatOf(seats: unknown, userId: string): number | null {
  return seatsOf(seats).find((s) => s.user_id === userId)?.seat_number ?? null;
}

export function seatLabel(seatNumber: number): string {
  return seatNumber === 0 ? "cox seat" : `${seatNumber} seat`;
}

const isCox = (m: SwapMember) => m.role === "coxswain" || m.is_coxswain === true;

/**
 * Teammates free to take the seat, best first: here at the boathouse, then
 * said they're coming, then haven't said. Anyone already in a boat that day,
 * away, or who said they can't make it is left out. Coxes are offered first
 * for a cox seat and last for a rowing seat.
 */
export function subCandidates(input: {
  members: SwapMember[];
  lineups: SwapLineup[];
  attendance?: SwapAttendance[];
  awayIds?: Iterable<string>;
  seatNumber: number;
  requesterId: string;
}): SubCandidate[] {
  const seated = new Set(input.lineups.flatMap((l) => seatsOf(l.seats).map((s) => s.user_id)));
  const away = new Set(input.awayIds ?? []);
  const att = new Map((input.attendance ?? []).map((a) => [a.user_id, a]));
  const forCox = input.seatNumber === 0;
  const seen = new Set<string>();
  const out: SubCandidate[] = [];
  for (const m of input.members) {
    if (seen.has(m.user_id)) continue;
    seen.add(m.user_id);
    if (m.role === "coach" || m.user_id === input.requesterId || seated.has(m.user_id) || away.has(m.user_id)) continue;
    const a = att.get(m.user_id);
    if (a?.status === "absent" && !a.arrived_at) continue;
    let rank = a?.arrived_at ? 0 : a?.status === "present" ? 1 : 2;
    let why = rank === 0 ? "At the boathouse" : rank === 1 ? "Said they're coming" : "Hasn't said";
    if (isCox(m) !== forCox) { rank += 10; why += forCox ? ", rows" : ", coxes"; }
    out.push({ user_id: m.user_id, name: m.name, why, rank });
  }
  return out.sort((x, y) => x.rank - y.rank || x.name.localeCompare(y.name));
}

export type SwapResult =
  | "requested" | "already" | "not_in_lineup" | "not_published" | "past"
  | "cancelled" | "not_open" | "filled" | "seat_changed" | "sub_not_on_team" | "sub_busy";

export function swapMessage(code: string | null | undefined): { text: string; ok: boolean } {
  switch (code) {
    case "requested": return { ok: true, text: "Your coach can see your seat is open and will find a sub." };
    case "already": return { ok: true, text: "You've already given up this seat." };
    case "cancelled": return { ok: true, text: "Done. The seat is yours again." };
    case "filled": return { ok: true, text: "Sub is in. The lineup is updated for everyone." };
    case "not_in_lineup": return { ok: false, text: "You're not in that boat." };
    case "not_published": return { ok: false, text: "That lineup isn't posted yet." };
    case "past": return { ok: false, text: "That practice has already happened." };
    case "not_open": return { ok: false, text: "That seat was already sorted out." };
    case "seat_changed": return { ok: false, text: "The lineup changed since they asked. Check the boat and edit it directly." };
    case "sub_not_on_team": return { ok: false, text: "That person isn't on the team." };
    case "sub_busy": return { ok: false, text: "They're already in a boat today." };
    default: return { ok: false, text: "That didn't go through. Try again." };
  }
}
