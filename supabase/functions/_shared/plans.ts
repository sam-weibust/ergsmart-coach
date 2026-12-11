/**
 * Server-side plan catalogue: the single source of truth for what a plan
 * costs. The client sends a plan id, a roster size and a billing interval;
 * it never sends an amount, so a tampered request can't buy a plan for $1.
 *
 * One paid plan, CrewSync Team, paid by the program, priced by roster size.
 * A year costs the same as ten months. These amounts must match the public
 * prices in src/lib/pricing.ts; a test checks that they do.
 *
 * Billing is not switched on yet: nothing in the app calls checkout.
 * Amounts are in cents, USD.
 */

export type PlanId = "team" | "org";
export type TeamSize = "30" | "75" | "150" | "150plus";
export type BillingInterval = "month" | "year";

export interface PlanSpec {
  /** Stripe product name shown on the checkout page and the invoice. */
  name: string;
  /** Entitlement tier written to profiles.subscription_tier. */
  tier: "pro" | "elite";
  /** Amount in cents for one billing interval. */
  amount: number;
  interval: BillingInterval;
  /** Team plans are bought by a coach on behalf of a team. */
  isTeam: boolean;
}

/** Monthly price in cents for each roster size. */
export const TEAM_MONTHLY_CENTS: Record<TeamSize, number> = {
  "30": 4900,
  "75": 7900,
  "150": 12900,
  "150plus": 19900,
};

/** A year is billed as this many months. */
export const ANNUAL_MONTHS = 10;

const SIZE_LABEL: Record<TeamSize, string> = {
  "30": "up to 30 athletes",
  "75": "up to 75 athletes",
  "150": "up to 150 athletes",
  "150plus": "more than 150 athletes",
};

/** Largest roster each size covers; null means no cap. */
export const TEAM_ROSTER_LIMIT: Record<TeamSize, number | null> = {
  "30": 30,
  "75": 75,
  "150": 150,
  "150plus": null,
};

export function isTeamSize(v: unknown): v is TeamSize {
  return v === "30" || v === "75" || v === "150" || v === "150plus";
}

export function isBillingInterval(v: unknown): v is BillingInterval {
  return v === "month" || v === "year";
}

/** The smallest size that fits a roster. */
export function teamSizeFor(athletes: number): TeamSize {
  if (athletes <= 30) return "30";
  if (athletes <= 75) return "75";
  if (athletes <= 150) return "150";
  return "150plus";
}

/**
 * Resolve a plan id, roster size and interval to its spec. Throws on anything
 * unrecognised rather than falling back to a default price.
 */
export function resolvePlan(planId: string, teamSize?: string | null, interval: string = "month"): PlanSpec {
  if (!isBillingInterval(interval)) throw new Error("interval must be month or year");
  const months = interval === "year" ? ANNUAL_MONTHS : 1;
  switch (planId) {
    case "team": {
      if (!isTeamSize(teamSize)) throw new Error("team_size is required for the team plan");
      return {
        name: `CrewSync Team (${SIZE_LABEL[teamSize]})`,
        tier: "elite",
        amount: TEAM_MONTHLY_CENTS[teamSize] * months,
        interval,
        isTeam: true,
      };
    }
    case "org":
      // Organization pricing wasn't part of the December change; unchanged.
      return {
        name: "CrewSync Organization (up to 5 teams, 500 athletes)",
        tier: "elite",
        amount: 71900 * months,
        interval,
        isTeam: true,
      };
    default:
      throw new Error(`Unknown plan: ${planId}`);
  }
}
