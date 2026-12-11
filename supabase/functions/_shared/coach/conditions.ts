/**
 * Go or no-go conditions: compares the hourly forecast for the boathouse
 * with the limits a coach set, over the hours of today's practice.
 *
 * Forecasts come from Open-Meteo (free, no key). Plain TypeScript with no
 * runtime imports, shared by the app and tests.
 */
import { addDays, formatMinutes } from "./time.ts";

export type ConditionStatus = "go" | "caution" | "no_go" | "unknown";

export interface ConditionLimits {
  /** sustained wind above this is a no-go (mph) */
  max_wind_mph: number;
  /** gusts above this are a no-go (mph) */
  max_gust_mph: number;
  /** water colder than this is a no-go (°F); null = don't check */
  min_water_temp_f: number | null;
  /** thunder in the forecast near practice is a no-go */
  stop_for_lightning: boolean;
  /** how long practice runs, in hours */
  practice_hours: number;
}

export const DEFAULT_LIMITS: ConditionLimits = {
  max_wind_mph: 15,
  max_gust_mph: 25,
  min_water_temp_f: null,
  stop_for_lightning: true,
  practice_hours: 2,
};

/** Within this share of a limit counts as caution. */
export const CAUTION_SHARE = 0.8;

/** WMO weather codes for thunderstorms. */
const THUNDER = new Set([95, 96, 99]);

export interface ForecastHour {
  /** local wall-clock time at the boathouse, "YYYY-MM-DDTHH:MM" */
  time: string;
  wind: number | null;
  gust: number | null;
  code: number | null;
  temp: number | null;
  rain: number | null;
}

export interface Reason {
  level: "no_go" | "caution" | "info";
  text: string;
}

export interface ConditionResult {
  status: ConditionStatus;
  reasons: Reason[];
  window: { from: string; to: string; label: string };
  peakWind: number | null;
  peakGust: number | null;
  airTemp: number | null;
  hours: ForecastHour[];
}

export function forecastUrl(lat: number, lon: number): string {
  const p = new URLSearchParams({
    latitude: lat.toFixed(4),
    longitude: lon.toFixed(4),
    hourly: "wind_speed_10m,wind_gusts_10m,weather_code,temperature_2m,precipitation_probability",
    wind_speed_unit: "mph",
    temperature_unit: "fahrenheit",
    timezone: "auto",
    forecast_days: "2",
  });
  return `https://api.open-meteo.com/v1/forecast?${p}`;
}

export function geocodeUrl(query: string): string {
  const p = new URLSearchParams({ name: query.trim().slice(0, 80), count: "5", language: "en", format: "json" });
  return `https://geocoding-api.open-meteo.com/v1/search?${p}`;
}

export interface Place { name: string; latitude: number; longitude: number }

/** Open-Meteo geocoding results as "Name, State, Country" places. */
export function parsePlaces(json: unknown): Place[] {
  const results = (json as { results?: unknown[] })?.results;
  if (!Array.isArray(results)) return [];
  const out: Place[] = [];
  for (const r of results as Record<string, unknown>[]) {
    const lat = Number(r.latitude), lon = Number(r.longitude);
    if (!validLatLon(lat, lon) || typeof r.name !== "string") continue;
    const parts = [r.name, r.admin1, r.country].filter((x) => typeof x === "string" && x) as string[];
    out.push({ name: [...new Set(parts)].join(", "), latitude: lat, longitude: lon });
  }
  return out;
}

export function validLatLon(lat: unknown, lon: unknown): boolean {
  return typeof lat === "number" && typeof lon === "number" && Number.isFinite(lat) && Number.isFinite(lon)
    && lat >= -90 && lat <= 90 && lon >= -180 && lon <= 180;
}

const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

/** Open-Meteo's hourly arrays as one row per hour. Bad input gives []. */
export function parseForecast(json: unknown): ForecastHour[] {
  const h = (json as { hourly?: Record<string, unknown[]> })?.hourly;
  if (!h || !Array.isArray(h.time)) return [];
  const col = (k: string) => (Array.isArray(h[k]) ? h[k] : []);
  const [wind, gust, code, temp, rain] = [
    col("wind_speed_10m"), col("wind_gusts_10m"), col("weather_code"), col("temperature_2m"), col("precipitation_probability"),
  ];
  return h.time.map((t, i) => ({
    time: String(t),
    wind: num(wind[i]), gust: num(gust[i]), code: num(code[i]), temp: num(temp[i]), rain: num(rain[i]),
  })).filter((x) => /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(x.time));
}

const pad = (n: number) => String(n).padStart(2, "0");
function stamp(date: string, minutes: number): string {
  let d = date, m = minutes;
  while (m >= 1440) { d = addDays(d, 1); m -= 1440; }
  return `${d}T${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
}

/**
 * The hours to judge: from the hour before practice (storms nearby before
 * launch matter) to the end of practice. With no practice time, the next
 * `hours` from now.
 */
export function practiceWindow(
  date: string, startMinutes: number | null, nowMinutes: number, hours: number,
): { from: string; to: string; label: string } {
  const len = Math.round(Math.min(6, Math.max(0.5, hours || 2)) * 60);
  if (startMinutes === null) {
    return { from: stamp(date, nowMinutes - (nowMinutes % 60)), to: stamp(date, nowMinutes + len), label: "the next few hours" };
  }
  const before = Math.max(0, startMinutes - 60);
  return {
    from: stamp(date, before - (before % 60)),
    to: stamp(date, startMinutes + len),
    label: `practice at ${formatMinutes(startMinutes)}`,
  };
}

const round = (n: number) => Math.round(n);

export function evaluateConditions(input: {
  hours: ForecastHour[];
  window: { from: string; to: string; label: string };
  limits: Partial<ConditionLimits> | null | undefined;
  waterTempF?: number | null;
}): ConditionResult {
  const limits = { ...DEFAULT_LIMITS, ...(input.limits ?? {}) };
  const inWindow = input.hours.filter((h) => h.time >= input.window.from && h.time <= input.window.to);
  const reasons: Reason[] = [];
  const max = (k: "wind" | "gust") => {
    const v = inWindow.map((h) => h[k]).filter((x): x is number => x !== null);
    return v.length ? Math.max(...v) : null;
  };
  const peakWind = max("wind"), peakGust = max("gust");
  const temps = inWindow.map((h) => h.temp).filter((x): x is number => x !== null);
  const airTemp = temps.length ? temps[0] : null;

  if (inWindow.length === 0 || (peakWind === null && peakGust === null)) {
    return { status: "unknown", reasons: [{ level: "info", text: "No forecast for those hours yet." }], window: input.window, peakWind, peakGust, airTemp, hours: inWindow };
  }

  const judge = (value: number | null, limit: number, what: string) => {
    if (value === null || !(limit > 0)) return;
    if (value > limit) reasons.push({ level: "no_go", text: `${what} up to ${round(value)} mph, over your ${round(limit)} mph limit.` });
    else if (value >= limit * CAUTION_SHARE) reasons.push({ level: "caution", text: `${what} up to ${round(value)} mph, close to your ${round(limit)} mph limit.` });
  };
  judge(peakWind, limits.max_wind_mph, "Wind");
  judge(peakGust, limits.max_gust_mph, "Gusts");

  if (limits.stop_for_lightning) {
    const storm = inWindow.find((h) => h.code !== null && THUNDER.has(h.code));
    if (storm) reasons.push({ level: "no_go", text: `Thunderstorms forecast around ${hourLabel(storm.time)}.` });
  }

  if (limits.min_water_temp_f !== null && limits.min_water_temp_f !== undefined) {
    const w = input.waterTempF;
    if (w === null || w === undefined) {
      reasons.push({ level: "caution", text: `No water temperature logged today. Your minimum is ${round(limits.min_water_temp_f)}°F.` });
    } else if (w < limits.min_water_temp_f) {
      reasons.push({ level: "no_go", text: `Water is ${round(w)}°F, under your ${round(limits.min_water_temp_f)}°F minimum.` });
    }
  }

  const status: ConditionStatus = reasons.some((r) => r.level === "no_go") ? "no_go"
    : reasons.some((r) => r.level === "caution") ? "caution" : "go";
  // Worst first
  const order = { no_go: 0, caution: 1, info: 2 } as const;
  reasons.sort((a, b) => order[a.level] - order[b.level]);
  return { status, reasons, window: input.window, peakWind, peakGust, airTemp, hours: inWindow };
}

/** "2026-12-11T15:00" → "3 PM" */
export function hourLabel(time: string): string {
  const h = Number(time.slice(11, 13));
  if (!Number.isFinite(h)) return time;
  const suffix = h < 12 ? "AM" : "PM";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12} ${suffix}`;
}

export const STATUS_LABEL: Record<ConditionStatus, string> = {
  go: "Go",
  caution: "Caution",
  no_go: "No-go",
  unknown: "No forecast",
};

/** Turns a settings row into limits, ignoring junk values. */
export function limitsFrom(row: Record<string, unknown> | null | undefined): ConditionLimits {
  const n = (v: unknown, lo: number, hi: number, d: number) => {
    const x = typeof v === "string" ? Number(v) : v;
    return typeof x === "number" && Number.isFinite(x) && x >= lo && x <= hi ? x : d;
  };
  const water = row?.min_water_temp_f;
  return {
    max_wind_mph: n(row?.max_wind_mph, 1, 60, DEFAULT_LIMITS.max_wind_mph),
    max_gust_mph: n(row?.max_gust_mph, 1, 80, DEFAULT_LIMITS.max_gust_mph),
    min_water_temp_f: water === null || water === undefined || water === "" ? null : n(water, 32, 90, 50),
    stop_for_lightning: row?.stop_for_lightning === false ? false : true,
    practice_hours: n(row?.practice_hours, 0.5, 6, DEFAULT_LIMITS.practice_hours),
  };
}
