/**
 * CrewSync Team pricing: the one place the public prices live.
 *
 * One paid plan, paid by the program. Every athlete and coach on the team is
 * included. Tiers go by roster size, and a year costs the same as ten months.
 *
 * Billing is not live: these prices are shown as "coming soon" and the app
 * stays free for now. Nothing here talks to Stripe. The amounts Stripe would
 * charge live server-side in supabase/functions/_shared/plans.ts, which still
 * holds the old beta catalogue and must be updated before billing is switched on.
 */

export type TeamTierId = "30" | "75" | "150" | "150plus";

export interface TeamTier {
  id: TeamTierId;
  /** Roster limit shown to coaches. */
  label: string;
  /** Short form for tight spaces. */
  shortLabel: string;
  /** USD per month, billed monthly. */
  monthly: number;
  /** Largest roster the tier covers, used for the per-athlete figure. */
  athletes: number | null;
}

export const TEAM_TIERS: TeamTier[] = [
  { id: "30", label: "Up to 30 athletes", shortLabel: "30 athletes", monthly: 49, athletes: 30 },
  { id: "75", label: "Up to 75 athletes", shortLabel: "75 athletes", monthly: 79, athletes: 75 },
  { id: "150", label: "Up to 150 athletes", shortLabel: "150 athletes", monthly: 129, athletes: 150 },
  { id: "150plus", label: "More than 150 athletes", shortLabel: "150+ athletes", monthly: 199, athletes: null },
];

/** A year is billed as this many months. */
export const ANNUAL_MONTHS = 10;

export const PLAN_NAME = "CrewSync Team";

/** Status line shown wherever prices appear, until billing is switched on. */
export const PRICING_STATUS = "Coming soon. Free for now.";

export function annualPrice(tier: TeamTier): number {
  return tier.monthly * ANNUAL_MONTHS;
}

/** Cost per athlete per month at a full roster, e.g. "$1.05". Null for the open tier. */
export function perAthleteMonthly(tier: TeamTier, interval: "month" | "year"): string | null {
  if (!tier.athletes) return null;
  const perMonth = interval === "year" ? annualPrice(tier) / 12 : tier.monthly;
  return `$${(perMonth / tier.athletes).toFixed(2)}`;
}

export function formatUsd(n: number): string {
  return `$${n.toLocaleString("en-US")}`;
}
