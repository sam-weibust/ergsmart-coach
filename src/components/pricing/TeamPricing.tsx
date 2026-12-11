import { useState } from "react";
import { cn } from "@/lib/utils";
import {
  ANNUAL_MONTHS,
  PRICING_STATUS,
  TEAM_TIERS,
  annualPrice,
  formatUsd,
  perAthleteMonthly,
} from "@/lib/pricing";

type Interval = "month" | "year";

/**
 * The four CrewSync Team tiers with a monthly / yearly switch.
 * Shown on the landing page, /pricing and /coaches. Prices are marked
 * coming soon: there is no buy button, because billing is not switched on.
 */
export default function TeamPricing({ className }: { className?: string }) {
  const [interval, setBilling] = useState<Interval>("month");

  return (
    <div className={cn("space-y-5", className)}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="inline-flex items-center rounded-md bg-accent-subtle px-3 py-1.5 text-sm font-semibold text-primary">
          {PRICING_STATUS}
        </span>

        <div role="radiogroup" aria-label="Billing period" className="inline-flex rounded-lg bg-sunken p-1">
          {(["month", "year"] as const).map((value) => (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={interval === value}
              onClick={() => setBilling(value)}
              className={cn(
                "min-h-[40px] rounded-md px-4 text-sm font-semibold transition-colors",
                interval === value
                  ? "bg-card text-foreground shadow-raised"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {value === "month" ? "Monthly" : `Yearly, ${12 - ANNUAL_MONTHS} months free`}
            </button>
          ))}
        </div>
      </div>

      <ul className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {TEAM_TIERS.map((tier) => {
          const amount = interval === "year" ? annualPrice(tier) : tier.monthly;
          const perAthlete = perAthleteMonthly(tier, interval);
          return (
            <li key={tier.id} className="panel flex flex-col">
              <span className="label-caption">{tier.label}</span>
              <span className="mt-3 flex items-baseline gap-1">
                <span className="data-value text-4xl font-bold text-foreground">{formatUsd(amount)}</span>
                <span className="text-sm text-muted-foreground">/{interval}</span>
              </span>
              <span className="mt-2 text-sm text-muted-foreground">
                {perAthlete ? `${perAthlete} per athlete a month at a full roster` : "No roster limit"}
              </span>
            </li>
          );
        })}
      </ul>

      <p className="text-sm text-muted-foreground">
        One plan for the whole team. Every athlete and coach on the roster is included, and nobody is
        charged until paid plans open.
      </p>
    </div>
  );
}
