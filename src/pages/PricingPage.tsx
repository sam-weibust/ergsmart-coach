import { Link } from "react-router-dom";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import LandingHeader from "@/components/landing/LandingHeader";
import LandingFooter from "@/components/landing/LandingFooter";
import TeamPricing from "@/components/pricing/TeamPricing";
import { ANNUAL_MONTHS, PLAN_NAME } from "@/lib/pricing";

/**
 * /pricing: the one CrewSync Team plan, priced by roster size.
 * Billing is not live, so there is no checkout here: prices are marked
 * coming soon and every team uses the app free for now.
 */

const INCLUDED: { name: string; line: string }[] = [
  { name: "Every athlete and coach", line: "Rowers, coxswains and the whole coaching staff join with the team code at no cost." },
  { name: "Practice days", line: "Attendance, workouts, lineups and the practice calendar." },
  { name: "Erg results", line: "Assigned pieces, Concept2 sync and the team leaderboard." },
  { name: "Lineup tools", line: "Seat racing, the lineup optimizer and the coach assistant." },
  { name: "Training plans", line: "Team plans, personal plans for athletes on the team, and spreadsheet import." },
  { name: "Messaging", line: "A coach-moderated team board, with coach messages every staff member can see." },
  { name: "Program tools", line: "Seasons, regattas, recruiting profiles, parent emails and the AD dashboard." },
];

const FAQ: { q: string; a: string }[] = [
  {
    q: "What does it cost right now?",
    a: "Nothing. Paid plans are coming soon, and every team uses CrewSync free until then. We will tell coaches well before anything changes.",
  },
  {
    q: "Do athletes pay?",
    a: "No. The program pays one price for the team, and every athlete and coach on the roster is included.",
  },
  {
    q: "How is the price set?",
    a: "By roster size: up to 30, 75 or 150 athletes, or more than 150. If your roster grows, you move up a tier.",
  },
  {
    q: "Is there a yearly option?",
    a: `Yes. A year costs the same as ${ANNUAL_MONTHS} months, which suits schools and clubs that budget once a year.`,
  },
  {
    q: "Will our data carry over when paid plans open?",
    a: "Yes. Rosters, results, lineups and plans all stay where they are. Only billing is added.",
  },
];

export default function PricingPage() {
  return (
    <div className="min-h-screen bg-background font-sans text-foreground antialiased">
      <LandingHeader />

      <main>
        <section aria-labelledby="pricing-title" className="border-b border-border">
          <div className="mx-auto max-w-6xl px-5 py-16 md:px-8 md:py-20">
            <p className="label-caption mb-3">{PLAN_NAME}</p>
            <h1 id="pricing-title" className="max-w-3xl text-4xl font-bold font-condensed md:text-6xl">
              One plan for the team. Athletes join free.
            </h1>
            <p className="mt-4 max-w-2xl text-lg text-muted-foreground">
              The program pays one price, set by roster size. Paid plans are coming soon, and
              CrewSync is free for every team until then.
            </p>
            <TeamPricing className="mt-10" />
            <div className="mt-8 flex flex-wrap gap-3">
              <Link
                to="/auth/signup"
                className="inline-flex h-12 items-center justify-center rounded-md bg-primary px-6 text-base font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
              >
                Get started free
              </Link>
              <Link
                to="/coaches"
                className="inline-flex h-12 items-center justify-center rounded-md border border-border-strong px-6 text-base font-semibold text-foreground transition-colors hover:bg-surface-2"
              >
                For coaches
              </Link>
            </div>
          </div>
        </section>

        <section aria-labelledby="included-title" className="border-b border-border bg-canvas">
          <div className="mx-auto max-w-6xl px-5 py-16 md:px-8 md:py-20">
            <p className="label-caption mb-3">What the plan includes</p>
            <h2 id="included-title" className="max-w-2xl text-3xl font-bold font-condensed md:text-5xl">
              Everything, for the whole roster.
            </h2>
            <ul className="mt-10 divide-y divide-border border-y border-border">
              {INCLUDED.map((item) => (
                <li
                  key={item.name}
                  className="flex flex-col gap-1 py-5 md:grid md:grid-cols-[240px_minmax(0,1fr)] md:items-baseline md:gap-8"
                >
                  <span className="text-base font-semibold text-foreground">{item.name}</span>
                  <span className="text-base text-muted-foreground">{item.line}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section aria-labelledby="faq-title" className="border-b border-border">
          <div className="mx-auto grid max-w-6xl gap-8 px-5 py-16 md:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)] md:gap-16 md:px-8 md:py-20">
            <div>
              <p className="label-caption mb-3">Questions</p>
              <h2 id="faq-title" className="text-3xl font-bold font-condensed md:text-5xl">
                About pricing.
              </h2>
            </div>
            <Accordion type="single" collapsible className="border-t border-border">
              {FAQ.map((item, i) => (
                <AccordionItem key={item.q} value={`faq-${i}`} className="border-b border-border">
                  <AccordionTrigger className="min-h-[56px] gap-4 py-5 text-left text-base font-semibold text-foreground hover:no-underline [&>svg]:h-5 [&>svg]:w-5 [&>svg]:text-muted-foreground">
                    {item.q}
                  </AccordionTrigger>
                  <AccordionContent className="pb-5 pr-9 text-base leading-relaxed text-muted-foreground">
                    {item.a}
                  </AccordionContent>
                </AccordionItem>
              ))}
            </Accordion>
          </div>
        </section>
      </main>

      <LandingFooter />
    </div>
  );
}
