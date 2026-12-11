import { useNavigate } from "react-router-dom";
import logoIcon from "@/assets/crewsync-logo-icon.jpg";
import { CalendarDays, CalendarRange, ClipboardList, FileText, Flag, Gauge, MessageSquare, Monitor, Ship } from "lucide-react";

const Coaches = () => {
  const navigate = useNavigate();

  const problemCards = [
    {
      icon: ClipboardList,
      title: "Lineups in Group Texts",
      desc: "Boat lineups built in Excel and sent by text mean version conflicts, no history, and athletes who never saw the change.",
    },
    {
      icon: Monitor,
      title: "Erg Results Everywhere",
      desc: "Scores scattered across Concept2 logbooks, screenshots and clipboards, never collected against the piece you assigned.",
    },
    {
      icon: FileText,
      title: "One Plan, Thirty Paces",
      desc: "A season plan in a spreadsheet can't give every athlete their own targets, and nobody can see who actually did the work.",
    },
  ];

  const featureCards = [
    {
      icon: CalendarDays,
      title: "Coach Today",
      desc: "Draft today's workout and publish it when you're ready; drafts stay hidden from athletes. Take attendance with live check-ins and see who is at practice before launch.",
    },
    {
      icon: Ship,
      title: "Lineups + Optimizer",
      desc: "Assign athletes seat by seat, coxswain to bow, and publish so everyone sees their boat. The AI lineup optimizer weighs erg, on-water and seat race data.",
    },
    {
      icon: Gauge,
      title: "Erg Piece Assignments",
      desc: "Assign pieces with targets relative to each athlete's 2K and collect results as they come in. Concept2 sync brings team results onto the team leaderboard.",
    },
    {
      icon: CalendarRange,
      title: "Team Training Plans",
      desc: "Generate one AI plan for the whole team, personalized to each athlete's 2K, or import the plan you already use from a spreadsheet. Athletes see it on their calendar.",
    },
    {
      icon: Flag,
      title: "Seat Racing",
      desc: "Log piece times and swaps as you race. The system calculates cumulative differentials and ranks automatically.",
    },
    {
      icon: MessageSquare,
      title: "Team Communication",
      desc: "A moderated message board, SafeSport-compliant coach messaging, push notifications and weekly progress emails to parents. Coxswains log practice from the launch.",
    },
  ];

  const stats = [
    { value: "51+", label: "Athletes on Platform" },
    { value: "1.8M", label: "Meters Tracked" },
    { value: "Free", label: "During Beta" },
  ];

  return (
    <div className="bg-background text-foreground" style={{ margin: 0, padding: 0 }}>
      <style>{`
        @keyframes fadeInUp { from { opacity: 0; transform: translateY(16px); } to { opacity: 1; transform: translateY(0); } }
        /* Colors come only from the design tokens (src/styles/design-tokens.css). */
        .nav-link { color: rgb(var(--text-secondary)); text-decoration: none; font-size: 12px; font-weight: 600; text-transform: uppercase; letter-spacing: .08em; transition: color .15s cubic-bezier(.4,0,.2,1); }
        .nav-link:hover { color: rgb(var(--text-primary)); }
        .feature-card { background: rgb(var(--surface-1)); border: 1px solid var(--border-strong); border-radius: 6px; padding: 24px; transition: background .2s cubic-bezier(.4,0,.2,1), transform .2s cubic-bezier(.4,0,.2,1); }
        .feature-card:hover { background: rgb(var(--surface-2)); transform: translateY(-2px); }
        .pricing-card { background: rgb(var(--surface-1)); border: 1px solid var(--border-strong); border-radius: 6px; padding: 28px; }
        /* Pill buttons, matching the marketing site. White on accent is 4.27:1,
           the documented primary-button exception (no token pair passes). */
        .btn-primary { background: rgb(var(--accent)); color: rgb(var(--text-primary)); border: 1px solid rgb(var(--accent)); padding: 14px 28px; border-radius: 100px; font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: .08em; cursor: pointer; transition: background .2s cubic-bezier(.4,0,.2,1), transform .15s cubic-bezier(.4,0,.2,1); text-decoration: none; display: inline-block; }
        .btn-primary:hover { background: rgb(var(--accent-hover)); border-color: rgb(var(--accent-hover)); transform: translateY(-1px); }
        .btn-outline { background: transparent; color: rgb(var(--text-primary)); border: 1px solid var(--border-strong); padding: 14px 28px; border-radius: 100px; font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: .08em; cursor: pointer; transition: border-color .2s cubic-bezier(.4,0,.2,1); text-decoration: none; display: inline-block; }
        .btn-outline:hover { border-color: rgb(var(--text-primary)); }
        @media (prefers-reduced-motion: reduce) { * { animation: none !important; transition: none !important; } }
        @media (max-width: 768px) {
          .coaches-features-grid { grid-template-columns: 1fr !important; }
          .coaches-problems-grid { grid-template-columns: 1fr !important; }
          .coaches-pricing-grid { grid-template-columns: 1fr !important; }
          .coaches-stats-grid { grid-template-columns: repeat(3, 1fr) !important; }
          .hero-btns { flex-direction: column !important; align-items: center !important; }
          .nav-links-row { display: none !important; }
          .footer-links { flex-direction: column !important; align-items: flex-start !important; gap: 12px !important; }
          .hide-mobile { display: none !important; }
        }
        @media (max-width: 480px) {
          .coaches-stats-grid { grid-template-columns: 1fr !important; }
        }
      `}</style>

      {/* ── NAVBAR ─────────────────────────────────────────────── */}
      <nav style={{
        padding: "0 24px", display: "flex", alignItems: "center",
        justifyContent: "space-between", height: "64px", position: "sticky", top: 0, zIndex: 100,
      }} className="bg-background border-b border-border">
        <div
          style={{ display: "flex", alignItems: "center", gap: "10px", cursor: "pointer" }}
          onClick={() => navigate("/")}
        >
          <img src={logoIcon} alt="CrewSync" style={{ height: "36px", width: "36px", objectFit: "contain", borderRadius: "8px" }} />
          <span className="text-foreground" style={{ fontWeight: 700, fontSize: "20px", letterSpacing: "-0.02em" }}>CrewSync</span>
        </div>
        <div className="nav-links-row" style={{ display: "flex", alignItems: "center", gap: "28px" }}>
          <a href="/" className="nav-link" onClick={(e) => { e.preventDefault(); navigate("/"); }}>Home</a>
          <a href="/pricing" className="nav-link" onClick={(e) => { e.preventDefault(); navigate("/pricing"); }}>Pricing</a>
          <a href="/auth" className="nav-link" onClick={(e) => { e.preventDefault(); navigate("/auth"); }}>Login</a>
          <button className="btn-primary" style={{ padding: "8px 18px", fontSize: "14px" }} onClick={() => navigate("/auth/signup")}>
            Get Started Free
          </button>
        </div>
        <button className="btn-primary hide-mobile" style={{ padding: "8px 18px", fontSize: "14px" }} onClick={() => navigate("/auth/signup")}>
          Get Started Free
        </button>
      </nav>

      {/* ── HERO ───────────────────────────────────────────────── */}
      <section className="bg-background" style={{
        padding: "90px 24px 80px", textAlign: "center",
        display: "flex", flexDirection: "column", alignItems: "center", position: "relative", overflow: "hidden",
      }}>
        <div style={{ position: "relative", maxWidth: "800px", animation: "fadeInUp 0.7s ease both" }}>
          <span className="bg-surface-2 border border-border-strong text-foreground" style={{ display: "inline-block", fontSize: "12px", fontWeight: 700, padding: "6px 16px", borderRadius: "100px", marginBottom: "28px", textTransform: "uppercase", letterSpacing: "0.08em" }}>
            FOR COACHES
          </span>
          <h1 className="text-foreground" style={{ fontSize: "clamp(2.2rem, 4.6vw, 3.4rem)", fontWeight: 700, lineHeight: 1, margin: "0 0 20px", letterSpacing: "-0.03em" }}>
            Run Your Whole Team<br />From One Place.
          </h1>
          <p className="text-muted-foreground" style={{ fontSize: "clamp(1rem, 2vw, 1.125rem)", lineHeight: 1.5, margin: "0 0 44px", maxWidth: "600px" }}>
            Workouts, lineups, attendance, erg pieces, seat racing and team training plans for high school, club and college programs. Athletes join your team with a code.
          </p>
          <div className="hero-btns" style={{ display: "flex", gap: "14px", justifyContent: "center", marginBottom: "20px" }}>
            <button
              className="btn-primary"
              style={{ fontSize: "16px", padding: "15px 32px" }}
              onClick={() => navigate("/auth/signup")}
            >
              Get Started Free
            </button>
            <a
              href="/coach-quickstart.html"
              className="btn-outline"
              style={{ fontSize: "16px", padding: "15px 32px" }}
              target="_blank"
              rel="noopener noreferrer"
            >
              Download Quick Start Guide
            </a>
          </div>
          <p className="text-subtle" style={{ fontSize: "12px", textTransform: "uppercase", letterSpacing: "0.08em", fontWeight: 600, margin: 0 }}>
            Free during beta.
          </p>
        </div>
      </section>

      {/* ── PROBLEM SECTION ────────────────────────────────────── */}
      <section className="bg-surface-1 border-y border-border" style={{ padding: "80px 24px" }}>
        <div style={{ maxWidth: "1100px", margin: "0 auto" }}>
          <h2 className="text-foreground" style={{ fontSize: "clamp(1.6rem, 3vw, 2.4rem)", fontWeight: 700, textAlign: "center", marginBottom: "12px", letterSpacing: "-0.02em" }}>
            Coaching is harder than it should be.
          </h2>
          <p className="text-muted-foreground" style={{ fontSize: "16px", textAlign: "center", marginBottom: "48px", maxWidth: "560px", margin: "0 auto 48px" }}>
            Most programs are held together by workarounds. CrewSync replaces them all.
          </p>
          <div className="coaches-problems-grid" style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "18px" }}>
            {problemCards.map((card) => (
              <div key={card.title} className="bg-surface-2 border border-border" style={{ borderRadius: "6px", padding: "28px 24px" }}>
                <span className="inline-flex items-center gap-1.5 bg-destructive/10 border border-destructive/30 text-foreground" style={{ fontSize: "11px", fontWeight: 700, padding: "4px 10px", borderRadius: "100px", marginBottom: "16px", letterSpacing: "0.08em" }}><span aria-hidden className="h-1.5 w-1.5 rounded-full bg-destructive" />PROBLEM</span>
                <card.icon className="text-primary" style={{ width: 24, height: 24, marginBottom: "12px" }} strokeWidth={1.75} aria-hidden />
                <h3 className="text-foreground" style={{ fontWeight: 700, fontSize: "16px", margin: "0 0 10px" }}>{card.title}</h3>
                <p className="text-muted-foreground" style={{ fontSize: "14px", lineHeight: 1.6, margin: 0 }}>{card.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── FEATURES SECTION ───────────────────────────────────── */}
      <section className="bg-background" style={{ padding: "80px 24px" }}>
        <div style={{ maxWidth: "1100px", margin: "0 auto" }}>
          <h2 className="text-foreground" style={{ fontSize: "clamp(1.6rem, 3vw, 2.4rem)", fontWeight: 700, textAlign: "center", marginBottom: "12px", letterSpacing: "-0.02em" }}>
            Built for how coaches actually work.
          </h2>
          <p className="text-muted-foreground" style={{ fontSize: "16px", textAlign: "center", maxWidth: "560px", margin: "0 auto 48px" }}>
            Six tools that replace the spreadsheets, group texts and disconnected apps. Plus season management, multi-season analytics, season recaps, regattas, a recruiting hub, team branding and an athletic director dashboard.
          </p>
          <div className="coaches-features-grid" style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "18px" }}>
            {featureCards.map((card) => (
              <div key={card.title} className="feature-card">
                <card.icon className="text-primary" style={{ width: 24, height: 24, marginBottom: "12px" }} strokeWidth={1.75} aria-hidden />
                <h3 className="text-foreground" style={{ fontWeight: 700, fontSize: "15px", margin: "0 0 8px" }}>{card.title}</h3>
                <p className="text-muted-foreground" style={{ fontSize: "14px", lineHeight: 1.6, margin: 0 }}>{card.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── SOCIAL PROOF ───────────────────────────────────────── */}
      <section className="bg-background" style={{ padding: "80px 24px" }}>
        <div style={{ maxWidth: "1100px", margin: "0 auto" }}>
          <div className="coaches-stats-grid" style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "32px", textAlign: "center" }}>
            {stats.map(({ value, label }) => (
              <div key={label} style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "6px" }}>
                <span className="text-foreground" style={{ fontSize: "2.5rem", fontWeight: 700, lineHeight: 1 }}>{value}</span>
                <span className="text-subtle" style={{ fontSize: "13px", textTransform: "uppercase", letterSpacing: "0.05em", fontWeight: 500 }}>{label}</span>
              </div>
            ))}
          </div>

        </div>
      </section>

      {/* ── PRICING ────────────────────────────────────────────── */}
      <section className="bg-surface-1 border-y border-border" style={{ padding: "80px 24px" }}>
        <div style={{ maxWidth: "900px", margin: "0 auto" }}>
          <h2 className="text-foreground" style={{ fontSize: "clamp(1.6rem, 3vw, 2.4rem)", fontWeight: 700, textAlign: "center", marginBottom: "12px", letterSpacing: "-0.02em" }}>
            Simple pricing for your program.
          </h2>
          <p className="text-muted-foreground" style={{ fontSize: "16px", textAlign: "center", marginBottom: "48px" }}>
            Free during beta — paid plans launch Fall 2026.
          </p>

          <div className="coaches-pricing-grid" style={{ display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: "24px", marginBottom: "32px" }}>
            {/* Team Pro */}
            <div className="pricing-card" style={{ position: "relative" }}>
              <div className="bg-surface-3 border border-border-strong text-foreground" style={{ position: "absolute", top: "-12px", left: "50%", transform: "translateX(-50%)", fontSize: "11px", fontWeight: 700, padding: "4px 14px", borderRadius: "100px", letterSpacing: "0.05em", whiteSpace: "nowrap" }}>
                FREE DURING BETA
              </div>
              <h3 className="text-foreground" style={{ fontWeight: 700, fontSize: "20px", margin: "16px 0 6px" }}>Team Pro</h3>
              <p className="text-muted-foreground" style={{ fontSize: "14px", margin: "0 0 4px" }}>Up to 30 athletes</p>
              <p className="text-foreground" style={{ fontSize: "2rem", fontWeight: 700, margin: "12px 0 20px", lineHeight: 1 }}>
                $49<span className="text-subtle" style={{ fontSize: "15px", fontWeight: 500 }}>/mo</span>
              </p>
              <ul style={{ listStyle: "none", margin: "0 0 28px", padding: 0, display: "flex", flexDirection: "column", gap: "10px" }}>
                {["Lineup Builder + Seat Racing", "Erg Piece Assignments + Attendance", "Practice Calendar + Spreadsheet Plan Import"].map((f) => (
                  <li key={f} className="text-foreground" style={{ display: "flex", alignItems: "flex-start", gap: "10px", fontSize: "14px" }}>
                    <span className="text-success" style={{ fontWeight: 700, marginTop: "1px", flexShrink: 0 }}>✓</span>
                    {f}
                  </li>
                ))}
              </ul>
              <button className="btn-primary" style={{ width: "100%", textAlign: "center" }} onClick={() => navigate("/auth/signup")}>
                Get Started Free
              </button>
            </div>

            {/* Elite Team */}
            <div className="pricing-card" style={{ borderColor: "rgb(var(--accent))", position: "relative" }}>
              <div className="bg-surface-3 border border-border-strong text-foreground" style={{ position: "absolute", top: "-12px", left: "50%", transform: "translateX(-50%)", fontSize: "11px", fontWeight: 700, padding: "4px 14px", borderRadius: "100px", letterSpacing: "0.05em", whiteSpace: "nowrap" }}>
                MOST POPULAR
              </div>
              <h3 className="text-foreground" style={{ fontWeight: 700, fontSize: "20px", margin: "16px 0 6px" }}>Elite Team</h3>
              <p className="text-muted-foreground" style={{ fontSize: "14px", margin: "0 0 4px" }}>Unlimited athletes</p>
              <p className="text-foreground" style={{ fontSize: "2rem", fontWeight: 700, margin: "12px 0 20px", lineHeight: 1 }}>
                $99<span className="text-subtle" style={{ fontSize: "15px", fontWeight: 500 }}>/mo</span>
              </p>
              <ul style={{ listStyle: "none", margin: "0 0 28px", padding: 0, display: "flex", flexDirection: "column", gap: "10px" }}>
                {["Everything in Team Pro", "AI team training plans + lineup optimizer", "Recruiting profiles + parent reports", "Athletic director dashboard"].map((f) => (
                  <li key={f} className="text-foreground" style={{ display: "flex", alignItems: "flex-start", gap: "10px", fontSize: "14px" }}>
                    <span className="text-success" style={{ fontWeight: 700, marginTop: "1px", flexShrink: 0 }}>✓</span>
                    {f}
                  </li>
                ))}
              </ul>
              <button className="btn-primary" style={{ width: "100%", textAlign: "center" }} onClick={() => navigate("/auth/signup")}>
                Get Started Free
              </button>
            </div>
          </div>

          <p style={{ textAlign: "center", margin: 0 }}>
            <a
              href="/pricing"
              onClick={(e) => { e.preventDefault(); navigate("/pricing"); }}
              className="text-foreground underline decoration-primary" style={{ fontWeight: 600, fontSize: "14px", textUnderlineOffset: "4px" }}
            >
              See full pricing details →
            </a>
          </p>
        </div>
      </section>

      {/* ── CTA SECTION ────────────────────────────────────────── */}
      <section className="bg-surface-1 border-t border-border" style={{ padding: "96px 24px", textAlign: "center" }}>
        <div style={{ maxWidth: "640px", margin: "0 auto" }}>
          <h2 className="text-foreground" style={{ fontSize: "clamp(1.8rem, 4vw, 2.8rem)", fontWeight: 700, margin: "0 0 16px", letterSpacing: "-0.03em" }}>
            Ready to run practice in CrewSync?
          </h2>
          <p className="text-muted-foreground" style={{ fontSize: "17px", margin: "0 0 40px", lineHeight: 1.6 }}>
            Create your team, share the join code, and publish tomorrow's workout in under 10 minutes. Free during beta.
          </p>
          <div className="hero-btns" style={{ display: "flex", gap: "14px", justifyContent: "center" }}>
            <button className="btn-primary" style={{ fontSize: "13px", padding: "15px 32px" }} onClick={() => navigate("/auth/signup")}>
              Get Started Free
            </button>
            <a
              href="/coach-quickstart.html"
              className="btn-outline"
              style={{ fontSize: "16px", padding: "15px 32px" }}
              target="_blank"
              rel="noopener noreferrer"
            >
              Download Quick Start Guide
            </a>
          </div>
        </div>
      </section>

      {/* ── FOOTER ─────────────────────────────────────────────── */}
      <footer className="bg-background border-t border-border" style={{ padding: "48px 24px" }}>
        <div style={{ maxWidth: "1100px", margin: "0 auto" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "32px", marginBottom: "36px" }}>
            <div>
              <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "10px" }}>
                <img src={logoIcon} alt="CrewSync" style={{ height: "32px", width: "32px", objectFit: "contain", borderRadius: "6px" }} />
                <span className="text-foreground" style={{ fontWeight: 700, fontSize: "18px" }}>CrewSync</span>
              </div>
              <p className="text-muted-foreground" style={{ fontSize: "14px", margin: 0 }}>Built for rowing programs and the coaches who run them.</p>
            </div>
            <nav className="footer-links" style={{ display: "flex", gap: "24px", flexWrap: "wrap", alignItems: "center" }}>
              {[
                { label: "Home", href: "/" },
                { label: "Pricing", href: "/pricing" },
                { label: "For Coaches", href: "/coaches" },
                { label: "Login", href: "/auth" },
              ].map(({ label, href }) => (
                <a
                  key={label}
                  href={href}
                  onClick={(e) => { e.preventDefault(); navigate(href); }}
                  className="text-muted-foreground hover:text-foreground transition-colors"
                  style={{ textDecoration: "none", fontSize: "14px" }}
                >
                  {label}
                </a>
              ))}
            </nav>
          </div>
          <div className="border-t border-border" style={{ paddingTop: "24px" }}>
            <p className="text-subtle" style={{ fontSize: "13px", margin: 0 }}>
              © {new Date().getFullYear()} CrewSync. All rights reserved.
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
};

export default Coaches;
