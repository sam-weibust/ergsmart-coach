import { Link } from "react-router-dom";
import { Logo } from "./LandingHeader";

const FOOTER_LINKS: { label: string; href: string; route?: boolean }[] = [
  { label: "Features", href: "#features" },
  { label: "Pricing", href: "/pricing", route: true },
  { label: "For Coaches", href: "/coaches", route: true },
  { label: "Privacy", href: "/privacy", route: true },
  { label: "Terms", href: "/terms", route: true },
];

const linkClass =
  "inline-flex min-h-[44px] items-center text-sm text-muted-foreground transition-colors hover:text-foreground";

const LandingFooter = () => (
  <footer className="border-t border-border bg-background">
    <div className="mx-auto max-w-6xl px-5 py-10 md:px-8">
      <div className="flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
        <Link to="/" aria-label="CrewSync home" className="self-start">
          <Logo size={28} />
        </Link>
        <nav aria-label="Footer">
          <ul className="flex flex-wrap gap-x-5 gap-y-0">
            {FOOTER_LINKS.map((l) => (
              <li key={l.label}>
                {l.route ? (
                  <Link to={l.href} className={linkClass}>
                    {l.label}
                  </Link>
                ) : (
                  <a href={l.href} className={linkClass}>
                    {l.label}
                  </a>
                )}
              </li>
            ))}
          </ul>
        </nav>
      </div>
      <p className="mt-6 border-t border-border pt-6 text-sm text-subtle">
        © {new Date().getFullYear()} CrewSync. Built for rowing programs.
      </p>
    </div>
  </footer>
);

export default LandingFooter;
