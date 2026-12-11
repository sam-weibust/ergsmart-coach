import { useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Capacitor } from "@capacitor/core";
import { supabase } from "@/integrations/supabase/client";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import LandingHeader from "@/components/landing/LandingHeader";
import LandingFooter from "@/components/landing/LandingFooter";
import DeviceFrame from "@/components/landing/DeviceFrame";
import { getLandingScreen, type LandingScreenKey } from "@/components/landing/screens";

// ─── Content ──────────────────────────────────────────────────────────────────

const PRACTICE_MORNING = [
  { time: "5:15", text: "Lineups are up. Every rower knows their boat and seat." },
  { time: "5:30", text: "Check-ins land on your phone as athletes walk in." },
  { time: "6:45", text: "Erg splits come back next to the lineup they inform." },
];

const STEPS: { key: LandingScreenKey; title: string; body: string }[] = [
  {
    key: "publish",
    title: "You publish the workout and the lineup",
    body: "Draft the piece and set the boats the night before. Drafts stay hidden until you publish, then every athlete sees the plan and their seat.",
  },
  {
    key: "check-in",
    title: "Athletes check in",
    body: "Rowers and coxswains check in from their phones. You see who is here, who is late and who is missing before the launch leaves the dock.",
  },
  {
    key: "results",
    title: "Results come back from the erg",
    body: "Splits come in from Concept2 sync or by hand, lined up against each athlete's 2K, so the next lineup starts from real numbers.",
  },
];

const INCLUDED: { name: string; line: string }[] = [
  { name: "Attendance", line: "Live check-ins at every practice, with a record across the season." },
  { name: "Lineups", line: "Build boats seat by seat, C through bow, and publish them to the team." },
  { name: "Workouts", line: "Draft in private, publish when ready. Athletes see it on their Today screen." },
  { name: "Erg results", line: "Assign a piece and collect every split, synced or entered by hand." },
  { name: "Messaging", line: "A coach-moderated team board and coach messages every staff member can see." },
  { name: "Training plans", line: "Generate a team plan or import yours, paced to each athlete's 2K." },
  { name: "Seasons and regattas", line: "Keep the practice calendar, the season and race weekends in one place." },
  { name: "Recruiting", line: "Athletes keep a recruiting profile and decide whether it is public." },
  { name: "Parent emails", line: "Parents get a regular update on their athlete's training." },
  { name: "AD dashboard", line: "Athletic directors see every team in the program from one view." },
];

const FAQ: { q: string; a: string }[] = [
  {
    q: "Do athletes pay?",
    a: "No. Athletes join free with your team's join code, and the team plan covers everyone on the roster. Coaches choose the plan; nobody on the team has to buy anything.",
  },
  {
    q: "Does it work with Concept2?",
    a: "Yes. Athletes connect their Concept2 Logbook in Settings, and synced pieces feed into team results. Erg pieces can also be entered by hand, so nobody is left out of a test.",
  },
  {
    q: "How does it handle SafeSport and privacy?",
    a: "Coach to athlete messages are visible to every coach on the team, so no conversation happens one-on-one out of view. The team board is coach moderated. Athletes control whether their recruiting profile is public.",
  },
  {
    q: "Can I import my existing plan?",
    a: "Yes. Export your plan from Excel or Google Sheets as a CSV and import it. CrewSync reads the sessions and personalizes the paces to each athlete's 2K.",
  },
];

// ─── Pieces ───────────────────────────────────────────────────────────────────

const primaryButton =
  "inline-flex h-12 items-center justify-center rounded-md bg-primary px-6 text-base font-semibold text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background";

const secondaryButton =
  "inline-flex h-12 items-center justify-center rounded-md border border-border-strong px-6 text-base font-semibold text-foreground transition-colors hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background";

// Buttons on the navy hero and closing band: white fill, navy text.
const onNavyPrimary =
  "inline-flex h-12 items-center justify-center rounded-md bg-on-accent px-6 text-base font-semibold text-primary transition-colors hover:bg-accent-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-on-accent focus-visible:ring-offset-2 focus-visible:ring-offset-app-bar";
const onNavySecondary =
  "inline-flex h-12 items-center justify-center rounded-md border border-on-accent/40 px-6 text-base font-semibold text-on-accent transition-colors hover:bg-on-accent/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-on-accent";

const SectionLabel = ({ children }: { children: React.ReactNode }) => (
  <p className="label-caption mb-3">{children}</p>
);

const SectionTitle = ({ id, children }: { id?: string; children: React.ReactNode }) => (
  <h2 id={id} className="max-w-2xl text-3xl font-bold font-condensed text-foreground md:text-5xl">
    {children}
  </h2>
);

// ─── Page ─────────────────────────────────────────────────────────────────────

const LandingPage = () => {
  const navigate = useNavigate();
  const heroShot = getLandingScreen("coach-today");

  // The native app has no marketing page: send it straight into the app.
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) navigate("/dashboard", { replace: true });
      else navigate("/auth", { replace: true });
    });
  }, [navigate]);

  return (
    <div className="min-h-screen bg-background font-sans text-foreground antialiased">
      <LandingHeader />

      <main>
        {/* ── Hero: the one navy block at the top, white type ─────────── */}
        <section className="bg-app-bar text-on-accent">
          <div className="mx-auto grid max-w-6xl gap-12 px-5 pb-16 pt-14 md:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] md:items-center md:gap-16 md:px-8 md:pb-24 md:pt-24">
            <div>
              <p className="label-caption mb-3 !text-on-accent/70">For rowing programs</p>
              <h1 className="text-5xl font-bold leading-[0.95] md:text-7xl">
                Run practice. Move the whole crew.
              </h1>
              <p className="mt-6 max-w-md text-lg font-normal leading-relaxed text-on-accent/80">
                Workouts, lineups, attendance and erg results for high school, club and college
                coaches, in one place your whole team opens before launch.
              </p>
              <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                <Link to="/auth/signup" className={onNavyPrimary}>
                  Get started
                </Link>
                <Link to="/coaches" className={onNavySecondary}>
                  For coaches
                </Link>
              </div>
            </div>

            {heroShot ? (
              <DeviceFrame src={heroShot.src} alt={heroShot.alt} />
            ) : (
              <div className="rounded-lg bg-on-accent p-5 text-foreground md:p-6">
                <p className="label-caption mb-2">A practice morning</p>
                <ol className="divide-y divide-border">
                  {PRACTICE_MORNING.map((row) => (
                    <li key={row.time} className="flex items-baseline gap-5 py-3.5">
                      <span className="data-value w-14 shrink-0 text-2xl text-primary">
                        {row.time}
                      </span>
                      <span className="text-base text-muted-foreground">{row.text}</span>
                    </li>
                  ))}
                </ol>
              </div>
            )}
          </div>
        </section>

        {/* ── How a practice day works ────────────────────────────────── */}
        <section aria-labelledby="how-title" className="border-b border-border">
          <div className="mx-auto max-w-6xl px-5 py-16 md:px-8 md:py-24">
            <SectionLabel>How a practice day works</SectionLabel>
            <SectionTitle id="how-title">From the night before to the last split.</SectionTitle>

            <ol className="mt-10 divide-y divide-border border-y border-border">
              {STEPS.map((step, i) => {
                const shot = getLandingScreen(step.key);
                return (
                  <li
                    key={step.key}
                    className="grid gap-4 py-8 md:grid-cols-[80px_minmax(0,1fr)] md:gap-8 md:py-10"
                  >
                    <span className="data-value text-2xl text-subtle" aria-hidden="true">
                      {String(i + 1).padStart(2, "0")}
                    </span>
                    <div
                      className={
                        shot
                          ? "grid gap-8 md:grid-cols-[minmax(0,1fr)_260px] md:items-center"
                          : undefined
                      }
                    >
                      <div>
                        <h3 className="text-xl font-semibold text-foreground">{step.title}</h3>
                        <p className="mt-2 max-w-xl text-base text-muted-foreground">{step.body}</p>
                      </div>
                      {shot && <DeviceFrame src={shot.src} alt={shot.alt} className="max-w-[260px]" />}
                    </div>
                  </li>
                );
              })}
            </ol>
          </div>
        </section>

        {/* ── What is included ────────────────────────────────────────── */}
        <section id="features" aria-labelledby="features-title" className="scroll-mt-16 border-b border-border bg-canvas">
          <div className="mx-auto max-w-6xl px-5 py-16 md:px-8 md:py-24">
            <SectionLabel>What is included</SectionLabel>
            <SectionTitle id="features-title">Everything a program runs on, for the whole team.</SectionTitle>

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

        {/* ── Pricing ─────────────────────────────────────────────────── */}
        <section id="pricing" aria-labelledby="pricing-title" className="scroll-mt-16 border-b border-border">
          <div className="mx-auto grid max-w-6xl gap-8 px-5 py-16 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] md:items-end md:gap-16 md:px-8 md:py-24">
            <div>
              <SectionLabel>Pricing</SectionLabel>
              <SectionTitle id="pricing-title">One plan for the team. Athletes join free.</SectionTitle>
            </div>
            <div>
              <p className="text-base text-muted-foreground">
                Plans are sized to your roster, and every athlete on the team is covered by the
                coach's plan. Programs with several teams can run them all under one organization.
              </p>
              <Link
                to="/pricing"
                className="mt-5 inline-flex min-h-[44px] items-center text-base font-semibold text-foreground underline decoration-primary decoration-2 underline-offset-[6px] hover:decoration-foreground"
              >
                See plans and pricing
              </Link>
            </div>
          </div>
        </section>

        {/* ── FAQ ─────────────────────────────────────────────────────── */}
        <section aria-labelledby="faq-title" className="border-b border-border">
          <div className="mx-auto grid max-w-6xl gap-8 px-5 py-16 md:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)] md:gap-16 md:px-8 md:py-24">
            <div>
              <SectionLabel>Questions</SectionLabel>
              <SectionTitle id="faq-title">What coaches ask first.</SectionTitle>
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

        {/* ── Final call to action ────────────────────────────────────── */}
        <section aria-labelledby="cta-title" className="bg-app-bar text-on-accent">
          <div className="mx-auto flex max-w-6xl flex-col gap-6 px-5 py-16 md:flex-row md:items-center md:justify-between md:px-8 md:py-20">
            <h2 id="cta-title" className="text-3xl font-bold md:text-4xl">
              Set up your team before tomorrow's practice.
            </h2>
            <Link to="/auth/signup" className={`${onNavyPrimary} shrink-0`}>
              Get started
            </Link>
          </div>
        </section>
      </main>

      <LandingFooter />
    </div>
  );
};

export default LandingPage;
