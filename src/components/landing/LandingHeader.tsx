import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Menu, X } from "lucide-react";
import logoIcon from "@/assets/crewsync-logo-icon.jpg";

const NAV_LINKS: { label: string; href: string; route?: boolean }[] = [
  { label: "Features", href: "#features" },
  { label: "Pricing", href: "#pricing" },
  { label: "For Coaches", href: "/coaches", route: true },
];

const linkClass =
  "inline-flex min-h-[44px] items-center text-sm font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-sm";

export const Logo = ({ size = 32 }: { size?: number }) => (
  <span className="inline-flex items-center gap-2.5">
    <img
      src={logoIcon}
      alt=""
      width={size}
      height={size}
      className="rounded-md object-contain"
      style={{ width: size, height: size }}
    />
    <span className="text-lg font-bold tracking-tight text-foreground">CrewSync</span>
  </span>
);

const LandingHeader = () => {
  const [open, setOpen] = useState(false);

  // Close the mobile menu if the viewport grows past the breakpoint.
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 768px)");
    const onChange = () => mq.matches && setOpen(false);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  const close = () => setOpen(false);

  return (
    <header className="sticky top-0 z-50 border-b border-border bg-background">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-6 px-5 md:px-8">
        <Link to="/" aria-label="CrewSync home" className="rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <Logo />
        </Link>

        <nav aria-label="Main" className="hidden items-center gap-8 md:flex">
          {NAV_LINKS.map((l) =>
            l.route ? (
              <Link key={l.label} to={l.href} className={linkClass}>
                {l.label}
              </Link>
            ) : (
              <a key={l.label} href={l.href} className={linkClass}>
                {l.label}
              </a>
            ),
          )}
        </nav>

        <div className="hidden items-center gap-6 md:flex">
          <Link to="/auth" className={linkClass}>
            Log in
          </Link>
          <Link
            to="/auth/signup"
            className="inline-flex h-10 items-center rounded-md bg-primary px-4 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
          >
            Get Started
          </Link>
        </div>

        <button
          type="button"
          className="-mr-2 inline-flex h-11 w-11 items-center justify-center rounded-md text-foreground hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:hidden"
          aria-label={open ? "Close menu" : "Open menu"}
          aria-expanded={open}
          aria-controls="landing-mobile-menu"
          onClick={() => setOpen((v) => !v)}
        >
          {open ? <X className="h-5 w-5" strokeWidth={1.5} /> : <Menu className="h-5 w-5" strokeWidth={1.5} />}
        </button>
      </div>

      {open && (
        <nav
          id="landing-mobile-menu"
          aria-label="Mobile"
          className="border-t border-border bg-background px-5 pb-5 md:hidden"
        >
          <ul className="divide-y divide-border">
            {NAV_LINKS.map((l) => (
              <li key={l.label}>
                {l.route ? (
                  <Link to={l.href} onClick={close} className="flex min-h-[52px] items-center text-base font-medium text-foreground">
                    {l.label}
                  </Link>
                ) : (
                  <a href={l.href} onClick={close} className="flex min-h-[52px] items-center text-base font-medium text-foreground">
                    {l.label}
                  </a>
                )}
              </li>
            ))}
            <li>
              <Link to="/auth" onClick={close} className="flex min-h-[52px] items-center text-base font-medium text-foreground">
                Log in
              </Link>
            </li>
          </ul>
          <Link
            to="/auth/signup"
            onClick={close}
            className="mt-3 flex h-12 w-full items-center justify-center rounded-md bg-primary text-base font-semibold text-primary-foreground"
          >
            Get Started
          </Link>
        </nav>
      )}
    </header>
  );
};

export default LandingHeader;
