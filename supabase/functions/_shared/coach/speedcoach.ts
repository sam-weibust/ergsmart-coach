/**
 * NK SpeedCoach import: reads the CSV that NK LiNK Logbook exports for a
 * SpeedCoach GPS session and turns each interval into an on-water piece with
 * 500 m splits, ready to attach to that day's lineup.
 *
 * The export has labelled blocks: "Session Information:" (name, start time,
 * type, speed input), "Session Summary:", "Interval Summaries:" and
 * "Per-Stroke Data:", each a header row, a units row, then data. Missing
 * values are "---". Distances are in meters or kilometers depending on the
 * device's units; times are MM:SS.t or HH:MM:SS.t.
 *
 * No runtime imports.
 */

export interface SpeedCoachSplit {
  /** Meters into the piece at the end of this split */
  interval: number;
  /** Pace for this split, seconds per 500 m */
  split_seconds: number;
}

export interface SpeedCoachPiece {
  index: number;
  distance_m: number;
  time_s: number;
  /** seconds per 500 m */
  split_s: number;
  stroke_rate: number | null;
  strokes: number | null;
  splits: SpeedCoachSplit[];
}

export interface SpeedCoachSession {
  name: string | null;
  type: string | null;
  /** YYYY-MM-DD, read as the device's local date */
  date: string | null;
  /** minutes after midnight */
  startMinutes: number | null;
  speedInput: "gps" | "impeller";
  pieces: SpeedCoachPiece[];
}

export type ParseResult = { ok: true; session: SpeedCoachSession } | { ok: false; error: string };

/** Splits one CSV line, honoring double quotes. */
export function parseCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = "";
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++; }
      else if (ch === '"') quoted = false;
      else cur += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") { out.push(cur.trim()); cur = ""; }
    else cur += ch;
  }
  out.push(cur.trim());
  return out;
}

/** "01:00.0", "00:02:37.2", "43:05.0" → seconds. null for "---" or junk. */
export function parseDuration(s: string | undefined): number | null {
  if (!s) return null;
  const m = /^(?:(\d+):)?(\d{1,2}):(\d{1,2}(?:\.\d+)?)$/.exec(s.trim());
  if (!m) return null;
  return (m[1] ? Number(m[1]) * 3600 : 0) + Number(m[2]) * 60 + Number(m[3]);
}

const num = (s: string | undefined): number | null => {
  if (s === undefined || s === "" || s === "---") return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
};

/** "11/14/16 07:38am", "10/22/2017 07:11AM", "11/05/16 10:02" (US month/day order) */
export function parseStartTime(s: string | null | undefined): { date: string | null; minutes: number | null } {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{2,4})(?:\s+(\d{1,2}):(\d{2})(?::\d{2})?\s*([ap]m)?)?/i.exec((s ?? "").trim());
  if (!m) return { date: null, minutes: null };
  const month = Number(m[1]);
  const day = Number(m[2]);
  let year = Number(m[3]);
  if (year < 100) year += 2000;
  if (month < 1 || month > 12 || day < 1 || day > 31) return { date: null, minutes: null };
  const date = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  if (m[4] === undefined) return { date, minutes: null };
  let hour = Number(m[4]);
  const ampm = m[6]?.toLowerCase();
  if (ampm === "pm" && hour < 12) hour += 12;
  if (ampm === "am" && hour === 12) hour = 0;
  return { date, minutes: hour > 23 ? null : hour * 60 + Number(m[5]) };
}

interface Block { header: string[]; units: string[]; rows: string[][] }

/** Finds a labelled block and returns its header, units and data rows. */
function readBlock(lines: string[][], label: string): Block | null {
  const start = lines.findIndex((l) => l[0]?.toLowerCase() === label.toLowerCase());
  if (start < 0) return null;
  let i = start + 1;
  while (i < lines.length && lines[i].every((c) => c === "")) i++;
  const header = lines[i] ?? [];
  const units = lines[i + 1] ?? [];
  const rows: string[][] = [];
  for (let j = i + 2; j < lines.length; j++) {
    const row = lines[j];
    if (row.every((c) => c === "")) break;
    if (/:$/.test(row[0] ?? "") && row.slice(1).every((c) => c === "")) break; // next block label
    rows.push(row);
  }
  return { header, units, rows };
}

const col = (header: string[], name: string) => header.findIndex((h) => h.toLowerCase() === name.toLowerCase());

/** 500 m splits from (distance, elapsed) points within one piece. A short last bit is paced to /500. */
export function splitsFromStrokes(points: { d: number; t: number }[], totalDistance: number, totalTime: number): SpeedCoachSplit[] {
  const pts = [{ d: 0, t: 0 }, ...points.filter((p) => p.d > 0 && p.t > 0).sort((a, b) => a.d - b.d)];
  if (totalDistance > (pts[pts.length - 1]?.d ?? 0)) pts.push({ d: totalDistance, t: totalTime });
  const timeAt = (d: number): number => {
    for (let i = 1; i < pts.length; i++) {
      if (pts[i].d >= d) {
        const a = pts[i - 1], b = pts[i];
        return b.d === a.d ? b.t : a.t + ((d - a.d) / (b.d - a.d)) * (b.t - a.t);
      }
    }
    return totalTime;
  };
  const splits: SpeedCoachSplit[] = [];
  let prevD = 0, prevT = 0;
  for (let mark = 500; mark <= totalDistance + 0.001; mark += 500) {
    const t = timeAt(mark);
    splits.push({ interval: mark, split_seconds: round1(t - prevT) });
    prevD = mark; prevT = t;
  }
  const rest = totalDistance - prevD;
  if (rest >= 100 && totalTime > prevT) {
    splits.push({ interval: Math.round(totalDistance), split_seconds: round1(((totalTime - prevT) / rest) * 500) });
  }
  return splits;
}

const round1 = (n: number) => Math.round(n * 10) / 10;

/** Pieces shorter than this are treated as paddling between pieces and skipped. */
export const MIN_PIECE_METERS = 100;

export function parseSpeedCoachCsv(text: string): ParseResult {
  const raw = text.replace(/^﻿/, "").split(/\r?\n/);
  if (raw.length > 200_000) return { ok: false, error: "That file is too large to be one session." };
  const lines = raw.map(parseCsvLine);
  const info = (label: string) => {
    for (const l of lines) {
      const i = l.findIndex((c) => c.toLowerCase() === `${label.toLowerCase()}:`);
      if (i >= 0 && i < 4) return l[i + 1] || null; // Session Information is the first column group
    }
    return null;
  };

  const intervals = readBlock(lines, "Interval Summaries:");
  if (!intervals || !lines.some((l) => l[0] === "Session Information:")) {
    return { ok: false, error: "This doesn't look like a SpeedCoach export. In NK LiNK Logbook, open the session and export it as CSV." };
  }

  const speedInput: "gps" | "impeller" = /imp/i.test(info("Speed Input") ?? "") ? "impeller" : "gps";
  const pick = (h: string[], gps: string, imp: string) => {
    const g = col(h, gps), p = col(h, imp);
    return speedInput === "impeller" ? [p, g] : [g, p];
  };

  const ih = intervals.header;
  const [distA, distB] = pick(ih, "Total Distance (GPS)", "Total Distance (IMP)");
  const timeCol = col(ih, "Total Elapsed Time");
  const rateCol = col(ih, "Avg Stroke Rate");
  const strokesCol = col(ih, "Total Strokes");
  const idxCol = col(ih, "Interval");
  if (timeCol < 0 || distA < 0) return { ok: false, error: "The interval table is missing distance or time." };
  const km = /kilomet/i.test(intervals.units[distA] ?? "");
  const toMeters = (n: number | null) => (n === null ? null : km ? n * 1000 : n);
  const distOf = (row: string[], a: number, b: number) => {
    const first = toMeters(num(row[a]));
    if (first && first > 0) return first;
    return b >= 0 ? toMeters(num(row[b])) : null;
  };

  // Per-stroke points, grouped by interval, for 500 m splits.
  const strokesBlock = readBlock(lines, "Per-Stroke Data:");
  const points = new Map<number, { d: number; t: number }[]>();
  if (strokesBlock) {
    const sh = strokesBlock.header;
    const [sa, sb] = pick(sh, "Distance (GPS)", "Distance (IMP)");
    const st = col(sh, "Elapsed Time");
    const si = col(sh, "Interval");
    const skm = /kilomet/i.test(strokesBlock.units[sa] ?? "");
    for (const row of strokesBlock.rows) {
      const i = num(row[si]);
      let d = num(row[sa]);
      if (!d && sb >= 0) d = num(row[sb]);
      const t = parseDuration(row[st]);
      if (i === null || d === null || t === null) continue;
      const arr = points.get(i) ?? [];
      arr.push({ d: skm ? d * 1000 : d, t });
      points.set(i, arr);
    }
  }

  const pieces: SpeedCoachPiece[] = [];
  for (const row of intervals.rows) {
    const index = num(row[idxCol]) ?? pieces.length + 1;
    const distance = distOf(row, distA, distB);
    const time = parseDuration(row[timeCol]);
    if (!distance || !time || distance < MIN_PIECE_METERS) continue;
    pieces.push({
      index,
      distance_m: Math.round(distance),
      time_s: round1(time),
      split_s: round1((time / distance) * 500),
      stroke_rate: rateCol >= 0 ? num(row[rateCol]) : null,
      strokes: strokesCol >= 0 ? num(row[strokesCol]) : null,
      splits: splitsFromStrokes(points.get(index) ?? [], distance, time),
    });
  }
  if (pieces.length === 0) return { ok: false, error: "No pieces of 100 m or more were found in this file." };

  const start = parseStartTime(info("Start Time"));
  return {
    ok: true,
    session: { name: info("Name"), type: info("Type"), date: start.date, startMinutes: start.minutes, speedInput, pieces },
  };
}

const STANDARD = [
  { label: "500m", m: 500 }, { label: "1000m", m: 1000 }, { label: "1500m", m: 1500 },
  { label: "2k", m: 2000 }, { label: "4k", m: 4000 }, { label: "5k", m: 5000 }, { label: "6k", m: 6000 },
];

/** "2k" when a piece is within 3% of a standard distance; long ones are steady state. */
export function pieceTypeFor(distance: number, timeSeconds: number): string {
  const hit = STANDARD.find((s) => Math.abs(distance - s.m) <= s.m * 0.03);
  if (hit) return hit.label;
  if (distance > 6500 || timeSeconds >= 20 * 60) return "steady state";
  return `${Math.round(distance / 10) * 10}m`;
}

export interface LineupChoice { id: string; practice_start_time?: string | null; boat_class?: string | null }

/** The lineup this session most likely belongs to: the only one that day, or the closest start time. */
export function guessLineup<T extends LineupChoice>(
  lineups: T[], startMinutes: number | null, toMinutes: (t: string | null | undefined) => number | null,
): T | null {
  if (lineups.length === 0) return null;
  if (lineups.length === 1) return lineups[0];
  if (startMinutes === null) return null;
  let best: T | null = null;
  let bestGap = Infinity;
  for (const l of lineups) {
    const m = toMinutes(l.practice_start_time ?? null);
    if (m === null) continue;
    const gap = Math.abs(m - startMinutes);
    if (gap < bestGap) { best = l; bestGap = gap; }
  }
  // More than 3 hours off is a different practice.
  return bestGap <= 180 ? best : null;
}
