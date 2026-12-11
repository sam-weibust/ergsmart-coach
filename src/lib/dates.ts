/**
 * Today's date on this device as YYYY-MM-DD.
 *
 * `new Date().toISOString()` gives the date in UTC, which in New York flips
 * to tomorrow at 7 PM (8 PM in summer): evening check-ins and lineups were
 * landing on the wrong day. Team dates are local dates, so use this.
 */
export function localToday(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}
