/**
 * The AI lineup suggestion (suggest-boat-lineup): prompt, the JSON shape the
 * model must return, and the checks on what comes back.
 *
 * Kept free of Deno and network imports so the Node test runner can exercise it.
 *
 * Why this exists: the function used to ask for JSON in prose and parse it with
 * indexOf("{") / lastIndexOf("}"). On Dec 11 2026 a live request failed with
 *   SyntaxError: Expected ',' or '}' after property value in JSON at position 1804
 * and the coach saw a raw parser error. The request now asks the API for
 * structured output against LINEUP_SCHEMA, and readLineupResponse turns
 * anything unusable (cut off, refused, unparseable) into a plain message
 * instead of a 500.
 */
import { extractJson } from "../extractJson.ts";

// Same as the app's BOAT_SEAT_COUNTS and HAS_COX (team-optimization/constants.ts),
// which count the cox as a seat and give the app's "2-" a cox.
export const SEAT_COUNTS: Record<string, number> = { "8+": 9, "4+": 5, "4-": 4, "2x": 2, "2-": 3, "1x": 1 };
const HAS_COX: Record<string, boolean> = { "8+": true, "4+": true, "2-": true, "4-": false, "2x": false, "1x": false };

/** Rowing seats only (the cox is not a seat number). */
export function rowerCountFor(boatClass: string): number {
  const total = SEAT_COUNTS[boatClass] ?? 8;
  return hasCoxFor(boatClass) ? total - 1 : total;
}

export function hasCoxFor(boatClass: string): boolean {
  return HAS_COX[boatClass] ?? boatClass.includes("+");
}

const SEAT = {
  type: "object",
  properties: {
    seat_number: { type: "integer" },
    user_id: { type: "string" },
    name: { type: "string" },
    rationale: { type: "string" },
  },
  required: ["seat_number", "user_id", "name", "rationale"],
  additionalProperties: false,
};

const COX = {
  type: "object",
  properties: {
    user_id: { type: "string" },
    name: { type: "string" },
    rationale: { type: "string" },
  },
  required: ["user_id", "name", "rationale"],
  additionalProperties: false,
};

/** JSON schema for output_config.format. */
export const LINEUP_SCHEMA = {
  type: "object",
  properties: {
    seats: { type: "array", items: SEAT },
    cox: { anyOf: [COX, { type: "null" }] },
    balance_score: { type: "integer" },
    balance_notes: { type: "string" },
    overall_rationale: { type: "string" },
  },
  required: ["seats", "cox", "balance_score", "balance_notes", "overall_rationale"],
  additionalProperties: false,
};

export function buildLineupPrompt(boatClass: string, lockedSeats: unknown, athletes: unknown): string {
  const rowers = rowerCountFor(boatClass);
  const hasCox = hasCoxFor(boatClass);
  return `Expert rowing coach optimizing a boat lineup.

Boat class: ${boatClass} (${rowers} rowing seat${rowers === 1 ? "" : "s"}${hasCox ? " plus a coxswain" : ", no coxswain"})
Locked seats (do not change): ${JSON.stringify(lockedSeats ?? [])}

Athletes:
${JSON.stringify(athletes)}

RULES:
- Rowing seats are numbered 1 to ${rowers}: seat 1 = bow (usually lightest), seat ${rowers} = stroke
- Put each athlete in at most one place, and use only user_id values from the athlete list
${hasCox ? "- Pick the coxswain separately in \"cox\" (lightest, best race IQ and leadership). The cox is not one of the rowing seats." : "- This boat has no coxswain: set \"cox\" to null"}
- Balance port (even seats) vs starboard (odd seats) by weight
- Strongest 2k performers at the stroke end (highest seats)
- Respect side_preference where possible
- balance_score is a whole number from 0 to 100
- Keep each rationale to one short sentence and overall_rationale to 2-3 sentences`;
}

export type LineupSeat = { seat_number: number; user_id: string; name: string; rationale: string };
export type LineupSuggestion = {
  seats: LineupSeat[];
  cox: { user_id: string; name: string; rationale: string } | null;
  balance_score: number;
  balance_notes: string;
  overall_rationale: string;
};

export type LineupRead =
  | { ok: true; suggestion: LineupSuggestion }
  | { ok: false; reason: "cut_off" | "refused" | "unreadable" | "empty"; message: string };

const TRY_AGAIN = "The AI couldn't put a lineup together this time. Please try again.";

/**
 * Read an Anthropic Messages API response body into a checked suggestion.
 * Seats outside 1..rowers, unknown athletes and repeats are dropped rather than
 * shown, since the coach would otherwise see a lineup that can't be saved.
 */
export function readLineupResponse(
  result: any,
  opts: { boatClass: string; athleteIds: string[] },
): LineupRead {
  const stop = result?.stop_reason;
  if (stop === "max_tokens") return { ok: false, reason: "cut_off", message: TRY_AGAIN };
  if (stop === "refusal") return { ok: false, reason: "refused", message: TRY_AGAIN };

  const text: string = (result?.content ?? [])
    .filter((b: any) => b?.type === "text" && typeof b.text === "string")
    .map((b: any) => b.text)
    .join("");

  let raw: any;
  try {
    raw = extractJson(text);
  } catch {
    return { ok: false, reason: "unreadable", message: TRY_AGAIN };
  }

  const rowers = rowerCountFor(opts.boatClass);
  const known = new Set(opts.athleteIds);
  const used = new Set<string>();
  const takenSeats = new Set<number>();

  let cox: LineupSuggestion["cox"] = null;
  if (hasCoxFor(opts.boatClass) && raw?.cox && known.has(String(raw.cox.user_id))) {
    cox = { user_id: String(raw.cox.user_id), name: String(raw.cox.name ?? ""), rationale: String(raw.cox.rationale ?? "") };
    used.add(cox.user_id);
  }

  const seats: LineupSeat[] = [];
  for (const s of Array.isArray(raw?.seats) ? raw.seats : []) {
    const n = Number(s?.seat_number);
    const id = String(s?.user_id ?? "");
    if (!Number.isInteger(n) || n < 1 || n > rowers) continue;
    if (!known.has(id) || used.has(id) || takenSeats.has(n)) continue;
    used.add(id);
    takenSeats.add(n);
    seats.push({ seat_number: n, user_id: id, name: String(s.name ?? ""), rationale: String(s.rationale ?? "") });
  }
  if (seats.length === 0) return { ok: false, reason: "empty", message: TRY_AGAIN };
  seats.sort((a, b) => a.seat_number - b.seat_number);

  const score = Math.round(Number(raw?.balance_score));
  return {
    ok: true,
    suggestion: {
      seats,
      cox,
      balance_score: Number.isFinite(score) ? Math.min(100, Math.max(0, score)) : 0,
      balance_notes: String(raw?.balance_notes ?? ""),
      overall_rationale: String(raw?.overall_rationale ?? ""),
    },
  };
}
