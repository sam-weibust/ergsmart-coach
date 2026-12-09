# Design review: tab visibility, color tokens, landing page

Branch `team-focus-rework`. Commits: Job 1 `e1f6f49`, Job 2 `8dfb9ef`, Job 3 `aae8e9c`.

Screenshots (Playwright, Chromium, full page, 390x844 and 1280x800):
- `before/` – public pages before any change
- `after/` – the same pages after all three jobs
- `after-job2/`, `after-job3/` – intermediate checks (Job 3 also has the open mobile menu and an open FAQ item)

Signed-in screens (bottom navs, Coach Today, athlete tabs) were **not** screenshotted. The test accounts were not available (CLAUDE.md lists none and no passwords exist in the repo), and the owner chose to skip signed-in screens for this run.

## Job 1: selected tab invisible

**Cause:** both bottom navs colored the active tab with the team brand color. The default brand color `#1A1A2E` on the nav surface is **1.05:1**, so the selected tab disappeared. Inactive tabs used text-tertiary `#4E6580` at 2.7:1.

**Fix:** a single `src/components/BottomNav.tsx` used by both apps, with token colors only.

| Element | Color | Contrast on nav (surface-1) |
|---|---|---|
| Active label | text-primary white | 17.7:1 |
| Active icon and 2px indicator line above it | accent `#2272FF` | 4.1:1 (non-text, needs 3:1) |
| Inactive label and icon | text-tertiary `#8095B2` | 5.8:1 |

Content clearance under the nav is exactly the 64px nav height plus the bottom safe area. The extra padding the athlete tabs added on top of that was removed.

**Verification:** computed contrast only; no screenshots (see above).

## Job 2: one color system

The single token file is `src/styles/design-tokens.css`. It is mirrored in `src/lib/design-system.ts` for charts and canvas, and exposed through `tailwind.config.ts`. The landing page uses the same tokens.

**Palette changes:**
- **text-tertiary:** `#8095B2` instead of the requested `#6B82A0`, which measures 4.14:1 on surface-2 and fails. `#8095B2` measures 4.59:1 or better on every surface.
- **Accent as small text:** renders as accent-hover `#3A80FF`, which passes on canvas (5.11) and surface-1 (4.81).

**Replacements:** 2,111 hard-coded hits across 143 files were replaced. The full before and after lists and the contrast tables are in `../COLOR_AUDIT.md`.

**Remaining hard-coded colors after a re-run of the grep (all intentional):**
- **Google sign-in logo and Apple Health icon:** third-party brand marks.
- **`ui/chart.tsx` selectors:** they only match recharts' default lines so those can be overridden.
- **`index.html`, manifests and `coach-quickstart.html`:** static files that cannot read CSS variables, so they hold canvas or token values directly.
- **Team color and forum category colors:** data the user chooses, stored in the database.

**Known contrast exceptions:**
- **Primary buttons:** white on accent is **4.27:1**. No pair of palette colors reaches 4.5:1 on the accent.
- **Accent-hover text on surface-2:** 4.44:1. Not every `text-primary` use was checked individually; most are icons.

**How the edits were made:** about 2,100 edits came from a mapping script, followed by a hand review of the live screens and public pages. A few icons in screens that are no longer reachable lost their blue tint.

## Job 3: landing page

**Style:**
- Dark, on the app tokens, Space Grotesk only.
- The three.js backgrounds, the force-curve ribbon, gradients, Proxima Nova, DM Serif and scroll animations were removed.
- The live stat counters, which called Supabase every 30 seconds, were also removed.

**Header:** sticky on canvas with a hairline border: logo, Features, Pricing, For Coaches, Log in, Get Started. On mobile the links open from a menu button.

**Sections, in order:**
1. **Hero:** "Run practice. Move the whole crew."
2. **How a practice day works:** three steps.
3. **What is included:** ten rows.
4. **Pricing:** summary only, no prices.
5. **FAQ:** do athletes pay, Concept2, SafeSport and privacy, importing a plan.
6. **Final call to action and footer.**

**Screenshots, not done:** the hero and steps were meant to show real app screenshots, but none could be captured without a signed-in session. Fake mockups were not allowed, so:
- `DeviceFrame` renders only images listed in `src/components/landing/screens.ts`, which is empty for now.
- Until it is filled, the hero shows a plain "A practice morning" timeline and the steps are text only.

To finish, sign in, capture Coach Today plus the publish, check-in and results screens into `public/landing/`, and list them in `screens.ts`.

The live database was not seeded with demo data, because the screenshots it was meant for could not be taken.

## Flagged, not changed
- **`/coaches` testimonial:** the page has a quote attributed to "Coach Placeholder, Head Coach, University Rowing Program". It reads as a real testimonial and should be replaced or removed before launch.
- **`/coaches` prices:** 49 and 99 a month, which do not match `/pricing`. Prices were out of scope.
- **`/auth` copy:** still says "Your personalized rowing training partner". Auth was out of scope.
