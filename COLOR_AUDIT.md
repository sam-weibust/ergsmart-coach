# Color audit (Job 2: standardize every color)

Scanner: `audit.py` (session scratchpad) greps `src/`, `public/` and `index.html` (text files only; node_modules, fonts and binary icons skipped; generated `src/integrations/supabase/types.ts` skipped) for hex literals, `rgb(`/`rgba(`/`hsl(`/`hsla(` literals (token references like `rgb(var(--x))` are not counted), named CSS colors in color props, Tailwind palette classes (bg/text/border/ring/fill/stroke/from/via/to/divide/outline/shadow/accent/caret/decoration/placeholder + slate..rose/white/black) and `dark:` variants.

## Final palette

| Token | Value | Tailwind |
|---|---|---|
| canvas | `#08121F` | bg-background |
| surface-1 | `#0D1929` | bg-surface-1 |
| surface-2 | `#132036` | bg-surface-2 / bg-card / bg-muted |
| surface-3 | `#1A2C47` | bg-surface-3 / bg-accent (shadcn hover) |
| border | `rgba(255,255,255,0.07)` | border-border |
| border-strong | `rgba(255,255,255,0.14)` | border-border-strong / border-input |
| text-primary | `#FFFFFF` | text-foreground |
| text-secondary | `#8A9FBB` | text-muted-foreground |
| text-tertiary | `#8095B2` | text-subtle |
| accent | `#2272FF` | bg-primary / border-primary / ring-primary |
| accent-hover | `#3A80FF` | bg-primary-hover; text-primary (accent used as text resolves to accent-hover) |
| success | `#22C55E` | *-success |
| warning | `#F59E0B` | *-warning |
| danger | `#EF4444` | *-destructive |

Sources of truth: `src/styles/design-tokens.css` (CSS), `src/lib/design-system.ts` (TS mirror: `colors`, `withAlpha`, `chart`), wired in `tailwind.config.ts`. The unused shadcn `sidebar` palette was removed from Tailwind. Translucent variants (`bg-primary/10`, `withAlpha(colors.x, a)`) are the only tints.

## Contrast

WCAG 2.x ratios computed by `contrast.py` (scratchpad). Text needs 4.5:1 (3:1 for large text >= 24px, or >= 18.66px bold, and for icons/borders).

| text \ bg | canvas | surface-1 | surface-2 | surface-3 |
|---|---|---|---|---|
| text-primary | 18.81 | 17.67 | 16.31 | 14.05 |
| text-secondary | 6.95 | 6.53 | 6.02 | 5.19 |
| text-tertiary | 6.14 | 5.77 | 5.33 | 4.59 |
| accent | 4.41 | 4.14 | 3.82 | 3.29 |
| accent-hover | 5.11 | 4.81 | 4.44 | 3.82 |
| success | 8.25 | 7.76 | 7.16 | 6.16 |
| warning | 8.76 | 8.23 | 7.59 | 6.54 |
| danger | 5.00 | 4.70 | 4.33 | 3.73 |

Tinted backgrounds (status/10 and /20 over surface-2) with matching status text and foreground:
| text | bg | ratio |
|---|---|---|
| success | success/10 on surface-2 | 6.05 |
| text-primary | success/10 on surface-2 | 13.79 |
| text-secondary | success/10 on surface-2 | 5.09 |
| text-tertiary | success/10 on surface-2 | 4.50 |
| success | success/10 on canvas | 7.13 |
| text-primary | success/10 on canvas | 16.25 |
| text-secondary | success/10 on canvas | 6.00 |
| text-tertiary | success/10 on canvas | 5.31 |
| success | success/15 on surface-2 | 5.49 |
| text-primary | success/15 on surface-2 | 12.51 |
| text-secondary | success/15 on surface-2 | 4.62 |
| text-tertiary | success/15 on surface-2 | 4.09 |
| success | success/15 on canvas | 6.49 |
| text-primary | success/15 on canvas | 14.79 |
| text-secondary | success/15 on canvas | 5.46 |
| text-tertiary | success/15 on canvas | 4.83 |
| success | success/20 on surface-2 | 4.96 |
| text-primary | success/20 on surface-2 | 11.29 |
| text-secondary | success/20 on surface-2 | 4.17 |
| text-tertiary | success/20 on surface-2 | 3.69 |
| success | success/20 on canvas | 5.84 |
| text-primary | success/20 on canvas | 13.32 |
| text-secondary | success/20 on canvas | 4.92 |
| text-tertiary | success/20 on canvas | 4.35 |
| warning | warning/10 on surface-2 | 6.47 |
| text-primary | warning/10 on surface-2 | 13.89 |
| text-secondary | warning/10 on surface-2 | 5.13 |
| text-tertiary | warning/10 on surface-2 | 4.54 |
| warning | warning/10 on canvas | 7.61 |
| text-primary | warning/10 on canvas | 16.34 |
| text-secondary | warning/10 on canvas | 6.04 |
| text-tertiary | warning/10 on canvas | 5.34 |
| warning | warning/15 on surface-2 | 5.87 |
| text-primary | warning/15 on surface-2 | 12.62 |
| text-secondary | warning/15 on surface-2 | 4.66 |
| text-tertiary | warning/15 on surface-2 | 4.12 |
| warning | warning/15 on canvas | 6.92 |
| text-primary | warning/15 on canvas | 14.87 |
| text-secondary | warning/15 on canvas | 5.49 |
| text-tertiary | warning/15 on canvas | 4.86 |
| warning | warning/20 on surface-2 | 5.29 |
| text-primary | warning/20 on surface-2 | 11.37 |
| text-secondary | warning/20 on surface-2 | 4.20 |
| text-tertiary | warning/20 on surface-2 | 3.71 |
| warning | warning/20 on canvas | 6.22 |
| text-primary | warning/20 on canvas | 13.36 |
| text-secondary | warning/20 on canvas | 4.94 |
| text-tertiary | warning/20 on canvas | 4.37 |
| danger | danger/10 on surface-2 | 3.99 |
| text-primary | danger/10 on surface-2 | 15.02 |
| text-secondary | danger/10 on surface-2 | 5.55 |
| text-tertiary | danger/10 on surface-2 | 4.91 |
| danger | danger/10 on canvas | 4.63 |
| text-primary | danger/10 on canvas | 17.43 |
| text-secondary | danger/10 on canvas | 6.44 |
| text-tertiary | danger/10 on canvas | 5.69 |
| danger | danger/15 on surface-2 | 3.79 |
| text-primary | danger/15 on surface-2 | 14.26 |
| text-secondary | danger/15 on surface-2 | 5.27 |
| text-tertiary | danger/15 on surface-2 | 4.66 |
| danger | danger/15 on canvas | 4.39 |
| text-primary | danger/15 on canvas | 16.53 |
| text-secondary | danger/15 on canvas | 6.10 |
| text-tertiary | danger/15 on canvas | 5.40 |
| danger | danger/20 on surface-2 | 3.57 |
| text-primary | danger/20 on surface-2 | 13.44 |
| text-secondary | danger/20 on surface-2 | 4.96 |
| text-tertiary | danger/20 on surface-2 | 4.39 |
| danger | danger/20 on canvas | 4.13 |
| text-primary | danger/20 on canvas | 15.53 |
| text-secondary | danger/20 on canvas | 5.74 |
| text-tertiary | danger/20 on canvas | 5.07 |
| accent | accent/10 on surface-2 | 3.43 |
| text-primary | accent/10 on surface-2 | 14.62 |
| text-secondary | accent/10 on surface-2 | 5.40 |
| text-tertiary | accent/10 on surface-2 | 4.78 |
| accent-hover | accent/10 on surface-2 | 3.98 |
| accent | accent/10 on canvas | 4.01 |
| text-primary | accent/10 on canvas | 17.10 |
| text-secondary | accent/10 on canvas | 6.32 |
| text-tertiary | accent/10 on canvas | 5.59 |
| accent-hover | accent/10 on canvas | 4.65 |
| accent | accent/15 on surface-2 | 3.22 |
| text-primary | accent/15 on surface-2 | 13.76 |
| text-secondary | accent/15 on surface-2 | 5.08 |
| text-tertiary | accent/15 on surface-2 | 4.50 |
| accent-hover | accent/15 on surface-2 | 3.74 |
| accent | accent/15 on canvas | 3.78 |
| text-primary | accent/15 on canvas | 16.13 |
| text-secondary | accent/15 on canvas | 5.96 |
| text-tertiary | accent/15 on canvas | 5.27 |
| accent-hover | accent/15 on canvas | 4.39 |
| accent | accent/20 on surface-2 | 3.03 |
| text-primary | accent/20 on surface-2 | 12.92 |
| text-secondary | accent/20 on surface-2 | 4.77 |
| text-tertiary | accent/20 on surface-2 | 4.22 |
| accent-hover | accent/20 on surface-2 | 3.51 |
| accent | accent/20 on canvas | 3.54 |
| text-primary | accent/20 on canvas | 15.13 |
| text-secondary | accent/20 on canvas | 5.59 |
| text-tertiary | accent/20 on canvas | 4.94 |
| accent-hover | accent/20 on canvas | 4.11 |

Solid fills:
| text | bg | ratio |
|---|---|---|
| text-primary | accent | 4.27 |
| canvas | accent | 4.41 |
| text-primary | success | 2.28 |
| canvas | success | 8.25 |
| text-primary | warning | 2.15 |
| canvas | warning | 8.76 |
| text-primary | danger | 3.76 |
| canvas | danger | 5.00 |


### Rules applied

- Small labels (`.label-caption`, `text-xs uppercase`) use `text-subtle` or brighter. `text-subtle` passes on every surface (4.59 on surface-3). Opacity-reduced text (`text-muted-foreground/40`, `text-foreground/30` etc., 58 uses in 19 files) was replaced with `text-subtle` / `text-muted-foreground`, since e.g. secondary at 60% opacity drops under 4.5.
- Accent as text: Tailwind `textColor.primary` now resolves to accent-hover `#3A80FF` (5.11 canvas, 4.81 surface-1). Old blue/purple/indigo/pink small text converted to `text-foreground`; blue icons and large text use `text-primary` (icons need 3:1: accent 3.29 on surface-3 passes).
- Danger as text: red small text converted to `text-foreground` (danger is 4.33 on surface-2 and 3.73 on surface-3); the red signal is kept on the icon, dot, tint background (`bg-destructive/10`) or border. Red icons and large red numbers keep `text-destructive`.
- Success and warning as text pass everywhere, including on their own 10-20% tints (lowest: success on success/20 over surface-2 = 4.96).
- Solid fills: `--destructive-foreground` and `--success-foreground` now point at canvas (5.00 / 8.25). Mechanical conversion put `text-background` on solid warning/success/destructive chips. White on accent buttons stays (documented exception below).
- Button `link` variant: was accent text; now foreground text with an accent underline. `outline` hover no longer turns text accent.
- Recharts: global overrides in `src/index.css` set axis ticks to text-tertiary, axis lines to border-strong, tooltip to surface-3, tooltip items and legend text to text-primary/secondary (series color is never used for small text).
- Team branding: the stored team color is no longer used as text, icon, header background, tab bar background, logo ring or spinner color. Headers and sticky tab bars use `bg-surface-1`; active tabs use `border-primary`.

### Documented exceptions

- White (`text-primary-foreground`) on accent `#2272FF` = 4.27:1. No token pair reaches 4.5 on accent (canvas text is 4.41), so primary buttons, the pricing "Most Popular"/plan badges and the active segmented-control pill keep white on accent. Button text is 13-15px medium/semibold.
- Accent-hover as small text on surface-2 is 4.44 and on surface-3 3.82. Pre-existing `text-primary` small text inside cards (bg-card = surface-2) was not individually audited (352 `text-primary` uses, most of them icons); new code avoids it.

## Team branding (what was kept)

- `TeamBrandingContext` still loads and stores `teams.primary_color` and still sets `--team-color` / `--team-color-rgb` on `<html>` (nothing reads them in CSS now). The fallback default changed from navy `#1A1A2E` to `colors.accent`.
- The color picker / save in `CoachSettings` and `TeamBrandingSection` is unchanged. The branding preview is now a surface-2 row with a 4px team-color left stripe (the old preview put text on the raw team color).
- Kept as decoration only: the 3px team-color stripe under the header in the coach shell (`CoachApp.tsx`) and athlete shell (`Dashboard.tsx`), and the 4px top stripe on the public team portal and recruiting portal headers (`TeamPortalPage.tsx`, `RecruitingPortalPage.tsx`). These carry no text or state.
- Removed: team color as header/tab-bar background (CoachApp, Dashboard, AthleteTeamsView, TeamOptimizationDashboard, both portals), as text color (team name headings, Today heading, portal splits, portal trophy icon), as icon color (MoreTab, ChangeRoleSection), as spinner color (Dashboard), as logo ring (AthleteTeamsView, TeamOptimizationDashboard, TeamCalendar). `ChangeRoleSection` lost its `accentColor` prop (both callers updated).

## Before

Total outside token files and Job 3 files: **2111 hits in 143 files**. Job 3 files (`src/pages/LandingPage.tsx`, `src/components/landing/`) are listed but were not edited. Kinds: `hex`, `func` (rgb/hsl literal), `tw` (Tailwind palette class), `dark` (`dark:` variant), `named`.

### index.html: 2
- L11 hex `#08121F`
- L57 hex `#08121F`

### public/coach-quickstart.html: 31
- L11 hex `#f8f9fb`
- L12 hex `#1a202c`
- L16 hex `#0a1628`
- L23 hex `#fff`
- L29 func `rgba(`
- L35 func `rgba(`
- L36 func `rgba(`
- L37 hex `#7ba7f0`
- L51 hex `#fff`
- L52 hex `#e5e7eb`
- L60 hex `#0a1628`
- L65 hex `#4a5568`
- L69 hex `#fff`
- L70 hex `#e5e7eb`
- L83 hex `#2d6be4`
- L84 hex `#fff`
- L94 hex `#0a1628`
- L98 hex `#4a5568`
- L104 hex `#4a5568`
- L111 func `rgba(`
- L112 func `rgba(`
- L117 hex `#2d6be4`
- L122 hex `#0a1628`
- L128 hex `#fff`
- L134 func `rgba(`
- L140 hex `#2d6be4`
- L141 hex `#fff`
- L149 hex `#2459c7`
- L151 hex `#0a1628`
- L152 hex `#0a1628`
- L153 hex `#2d6be4`

### public/manifest.json: 2
- L7 hex `#08121F`
- L8 hex `#08121F`

### public/placeholder.svg: 6
- L1 hex `#EAEAEA`
- L1 hex `#FAFAFA`
- L1 hex `#C9C9C9`
- L1 hex `#fff`
- L1 hex `#666`
- L1 hex `#C9C9C9`

### public/site.webmanifest: 2
- L9 hex `#08121F`
- L10 hex `#08121F`

### src/App.css: 3
- L15 hex `#646cffaa`
- L18 hex `#61dafbaa`
- L41 hex `#888`

### src/App.tsx: 2
- L83 hex `#FFFFFF`
- L93 func `rgba(`

### src/components/AppStoreBanner.tsx: 8
- L58 hex `#FFFFFF`
- L59 hex `#E2E1E9`
- L64 func `hsla(`
- L76 hex `#1A1A2E`
- L79 hex `#6B6B7D`
- L91 hex `#1A1A2E`
- L92 hex `#ffffff`
- L113 hex `#6B6B7D`

### src/components/BottomNav.tsx: 1
- L10 hex `#1A1A2E`

### src/components/ErrorBoundary.tsx: 6
- L41 hex `#FFFFFF`
- L44 hex `#1A1A2E`
- L46 hex `#e24b4a`
- L48 hex `#6B6B7D`
- L53 hex `#1A1A2E`
- L53 hex `#fff`

### src/components/ThemeToggle.tsx: 4
- L14 dark `dark:-rotate-90`
- L14 dark `dark:scale-0`
- L15 dark `dark:rotate-0`
- L15 dark `dark:scale-100`

### src/components/WorkoutDisplay.tsx: 9
- L28 tw `bg-green-500/10`
- L28 tw `text-green-700`
- L28 tw `dark:text-green-400`
- L30 tw `bg-yellow-500/10`
- L30 tw `text-yellow-700`
- L30 tw `dark:text-yellow-400`
- L32 tw `bg-red-500/10`
- L32 tw `text-red-700`
- L32 tw `dark:text-red-400`

### src/components/coach/CoachApp.tsx: 3
- L254 tw `border-white/10`
- L258 tw `text-white`
- L260 tw `text-white/70`

### src/components/coach/CoachSettings.tsx: 2
- L67 hex `#1A1A2E`
- L620 hex `#1A1A2E`

### src/components/coach/GenerateTeamPlan.tsx: 1
- L108 tw `text-green-500`

### src/components/coach/ImportTeamPlan.tsx: 1
- L103 tw `text-green-500`

### src/components/coach/TeamPlans.tsx: 13
- L30 tw `bg-blue-500/20`
- L30 tw `text-blue-700`
- L30 tw `border-blue-500/30`
- L31 tw `bg-green-500/20`
- L31 tw `text-green-700`
- L31 tw `border-green-500/30`
- L32 tw `bg-purple-500/20`
- L32 tw `text-purple-700`
- L32 tw `border-purple-500/30`
- L155 tw `border-green-500/50`
- L165 tw `bg-green-500/20`
- L165 tw `text-green-700`
- L165 tw `border-green-500/30`

### src/components/dashboard/AccountSection.tsx: 6
- L36 tw `bg-red-500`
- L36 tw `bg-yellow-500`
- L36 tw `bg-blue-500`
- L36 tw `bg-green-500`
- L170 tw `text-green-600`
- L225 tw `text-green-600`

### src/components/dashboard/AlumniNetworkSection.tsx: 8
- L27 tw `bg-red-500`
- L28 tw `bg-blue-500`
- L29 tw `bg-green-500`
- L30 tw `bg-purple-500`
- L31 tw `bg-orange-500`
- L32 tw `bg-gray-500`
- L281 tw `text-white`
- L281 tw `bg-gray-500`

### src/components/dashboard/ApiCostDashboard.tsx: 1
- L89 tw `text-green-500`

### src/components/dashboard/AskSection.tsx: 1
- L263 dark `dark:prose-invert`

### src/components/dashboard/AthleticDirectorDashboard.tsx: 31
- L210 tw `text-green-500`
- L210 tw `text-amber-500`
- L210 tw `text-red-500`
- L214 tw `border-green-200`
- L214 tw `bg-green-50`
- L214 tw `dark:bg-green-950/20`
- L214 tw `border-amber-200`
- L214 tw `bg-amber-50`
- L214 tw `dark:bg-amber-950/20`
- L214 tw `border-red-200`
- L214 tw `bg-red-50`
- L214 tw `dark:bg-red-950/20`
- L432 tw `text-amber-600`
- L462 hex `#1A1A2E`
- L474 hex `#6366f1`
- L498 tw `text-red-500`
- L498 tw `text-amber-500`
- L532 tw `text-red-500`
- L656 tw `text-red-500`
- L682 hex `#1A1A2E`
- L682 hex `#1A1A2E`
- L717 hex `#1A1A2E`
- L717 hex `#1A1A2E`
- L731 tw `text-red-600`
- L735 tw `text-red-600`
- L775 tw `text-amber-700`
- L775 tw `dark:text-amber-400`
- L775 tw `bg-amber-50`
- L775 tw `dark:bg-amber-950/20`
- L775 tw `border-amber-200`
- L775 tw `dark:border-amber-800`

### src/components/dashboard/AwardsSection.tsx: 17
- L29 tw `bg-amber-700`
- L29 tw `text-white`
- L30 tw `bg-slate-400`
- L30 tw `text-white`
- L31 tw `bg-yellow-500`
- L31 tw `text-black`
- L32 tw `bg-cyan-300`
- L32 tw `text-black`
- L33 tw `from-blue-400`
- L33 tw `via-purple-400`
- L33 tw `to-pink-400`
- L33 tw `text-white`
- L38 tw `border-amber-700`
- L39 tw `border-slate-400`
- L40 tw `border-yellow-500`
- L41 tw `border-cyan-300`
- L42 tw `border-purple-400`

### src/components/dashboard/CalendarHeatmap.tsx: 6
- L55 tw `bg-blue-400/40`
- L92 tw `text-white/60`
- L93 tw `text-white/40`
- L109 tw `text-white/40`
- L129 tw `hover:ring-white/30`
- L142 tw `text-white/30`

### src/components/dashboard/ChangeRoleSection.tsx: 4
- L146 tw `bg-amber-500/10`
- L146 tw `border-amber-500/30`
- L146 tw `text-amber-700`
- L146 tw `dark:text-amber-400`

### src/components/dashboard/CoachComparison.tsx: 4
- L37 tw `text-yellow-500`
- L39 tw `text-gray-400`
- L41 tw `text-amber-600`
- L241 tw `text-green-600`

### src/components/dashboard/CollegeTargetsSection.tsx: 35
- L23 tw `bg-green-100`
- L23 tw `text-green-800`
- L23 tw `dark:bg-green-900/40`
- L23 tw `dark:text-green-300`
- L24 tw `bg-blue-100`
- L24 tw `text-blue-800`
- L24 tw `dark:bg-blue-900/40`
- L24 tw `dark:text-blue-300`
- L25 tw `bg-orange-100`
- L25 tw `text-orange-800`
- L25 tw `dark:bg-orange-900/40`
- L25 tw `dark:text-orange-300`
- L29 tw `bg-gray-100`
- L29 tw `text-gray-700`
- L29 tw `dark:bg-gray-800`
- L29 tw `dark:text-gray-300`
- L30 tw `bg-yellow-100`
- L30 tw `text-yellow-800`
- L30 tw `dark:bg-yellow-900/40`
- L30 tw `dark:text-yellow-300`
- L31 tw `bg-purple-100`
- L31 tw `text-purple-800`
- L31 tw `dark:bg-purple-900/40`
- L31 tw `dark:text-purple-300`
- L32 tw `bg-green-100`
- L32 tw `text-green-800`
- L32 tw `dark:bg-green-900/40`
- L32 tw `dark:text-green-300`
- L190 tw `text-amber-700`
- L190 tw `dark:text-amber-400`
- L190 tw `bg-amber-50`
- L190 tw `dark:bg-amber-950/30`
- L247 tw `text-green-600`
- L248 tw `text-blue-600`
- L249 tw `text-orange-600`

### src/components/dashboard/ComparisonSection.tsx: 1
- L371 func `hsl(`

### src/components/dashboard/Concept2Section.tsx: 1
- L226 tw `text-green-500`

### src/components/dashboard/CritiqueSection.tsx: 20
- L336 tw `text-green-600`
- L336 tw `dark:text-green-400`
- L337 tw `text-yellow-600`
- L337 tw `dark:text-yellow-400`
- L338 tw `text-red-600`
- L338 tw `dark:text-red-400`
- L344 tw `bg-green-500`
- L344 tw `bg-yellow-500`
- L344 tw `bg-red-500`
- L403 tw `text-green-500`
- L410 tw `text-green-500`
- L422 tw `text-yellow-500`
- L427 tw `border-yellow-500/50`
- L479 tw `border-red-500/40`
- L479 tw `bg-red-500/10`
- L479 tw `text-red-700`
- L479 tw `dark:text-red-400`
- L505 tw `bg-black`
- L554 tw `text-green-600`
- L554 tw `dark:text-green-400`

### src/components/dashboard/CrossTrainingSection.tsx: 3
- L26 hex `#10b981`
- L27 hex `#f59e0b`
- L28 hex `#3b82f6`

### src/components/dashboard/DashboardCommunityFeed.tsx: 16
- L205 tw `text-orange-400`
- L211 tw `text-amber-500`
- L308 hex `#3b82f6`
- L357 tw `text-amber-500`
- L387 tw `bg-amber-50`
- L387 tw `dark:bg-amber-950/20`
- L387 tw `border-amber-200`
- L387 tw `dark:border-amber-800/40`
- L389 tw `bg-slate-50`
- L389 tw `dark:bg-slate-800/30`
- L389 tw `border-slate-200`
- L389 tw `dark:border-slate-700/40`
- L390 tw `bg-orange-50`
- L390 tw `dark:bg-orange-950/20`
- L390 tw `border-orange-200`
- L390 tw `dark:border-orange-800/40`

### src/components/dashboard/DashboardHome.tsx: 33
- L360 tw `ring-white/20`
- L362 tw `text-white`
- L367 tw `text-white`
- L368 tw `bg-white/10`
- L368 tw `text-white/70`
- L369 tw `text-white/50`
- L376 tw `text-white/50`
- L376 tw `hover:text-white`
- L376 tw `hover:bg-white/10`
- L384 tw `text-white`
- L385 tw `text-white/50`
- L388 tw `text-white`
- L389 tw `text-white/50`
- L393 tw `text-orange-400`
- L394 tw `text-white`
- L396 tw `text-white/50`
- L423 tw `text-green-500`
- L440 tw `text-yellow-500`
- L452 tw `text-amber-500`
- L497 hex `#10b981`
- L497 hex `#f59e0b`
- L497 hex `#ef4444`
- L501 hex `#10b981`
- L501 hex `#f59e0b`
- L501 hex `#ef4444`
- L502 hex `#10b981`
- L502 hex `#f59e0b`
- L502 hex `#ef4444`
- L507 hex `#e63946`
- L507 hex `#e63946`
- L633 tw `text-green-600`
- L633 tw `border-green-200`
- L633 tw `hover:bg-green-50`

### src/components/dashboard/DeviceSection.tsx: 31
- L353 tw `border-blue-500/40`
- L353 tw `bg-blue-500/10`
- L353 tw `text-blue-700`
- L353 tw `dark:text-blue-400`
- L357 tw `text-blue-600`
- L357 tw `dark:text-blue-500`
- L366 tw `border-yellow-500/40`
- L366 tw `bg-yellow-500/10`
- L366 tw `text-yellow-700`
- L366 tw `dark:text-yellow-400`
- L370 tw `text-yellow-600`
- L370 tw `dark:text-yellow-500`
- L379 tw `border-yellow-500/40`
- L379 tw `bg-yellow-500/10`
- L379 tw `text-yellow-700`
- L379 tw `dark:text-yellow-400`
- L383 tw `text-yellow-600`
- L383 tw `dark:text-yellow-500`
- L390 tw `border-red-500/40`
- L390 tw `bg-red-500/10`
- L390 tw `text-red-700`
- L390 tw `dark:text-red-400`
- L394 tw `text-red-600`
- L394 tw `dark:text-red-500`
- L419 tw `text-red-500`
- L427 tw `bg-red-500`
- L430 tw `border-red-500/40`
- L430 tw `bg-red-500/10`
- L430 tw `text-red-600`
- L456 tw `text-green-500`
- L531 tw `text-red-500`

### src/components/dashboard/DirectorySection.tsx: 2
- L121 hex `#f59e0b`
- L152 hex `#f59e0b`

### src/components/dashboard/EmbeddedAIChat.tsx: 15
- L157 tw `bg-blue-50`
- L157 tw `dark:bg-blue-950/30`
- L157 tw `border-blue-200`
- L157 tw `dark:border-blue-800`
- L157 tw `text-blue-700`
- L157 tw `dark:text-blue-400`
- L167 tw `text-white`
- L168 tw `text-white/50`
- L173 tw `text-white/50`
- L173 tw `hover:text-white`
- L173 tw `hover:bg-white/10`
- L178 tw `text-white/50`
- L178 tw `hover:text-white`
- L178 tw `hover:bg-white/10`
- L214 dark `dark:prose-invert`

### src/components/dashboard/FoodDatabase.tsx: 38
- L154 hex `#f59e0b`
- L154 hex `#10b981`
- L154 hex `#3b82f6`
- L154 hex `#8b5cf6`
- L155 hex `#ef4444`
- L155 hex `#f59e0b`
- L155 hex `#3b82f6`
- L210 tw `text-red-500`
- L214 tw `text-amber-500`
- L218 tw `text-blue-500`
- L780 tw `text-yellow-500`
- L799 tw `text-orange-500`
- L802 tw `text-red-500`
- L802 tw `text-emerald-600`
- L813 tw `text-red-500`
- L814 tw `text-amber-500`
- L815 tw `text-blue-500`
- L874 tw `bg-black`
- L884 tw `border-white`
- L885 func `rgba(`
- L888 tw `bg-black/60`
- L898 tw `text-white`
- L898 tw `border-white/40`
- L962 tw `text-red-500`
- L1174 tw `text-red-500`
- L1178 tw `text-amber-500`
- L1182 tw `text-blue-500`
- L1203 tw `border-emerald-500/30`
- L1203 tw `bg-emerald-500/10`
- L1204 tw `text-emerald-700`
- L1204 tw `dark:text-emerald-400`
- L1211 tw `text-red-500`
- L1212 tw `text-amber-500`
- L1213 tw `text-blue-500`
- L1220 tw `text-emerald-500`
- L1221 tw `text-red-500`
- L1270 tw `text-emerald-500`
- L1271 tw `text-red-500`

### src/components/dashboard/ForceCurveCanvas.tsx: 20
- L40 func `rgba(`
- L41 func `rgba(`
- L57 hex `#1A1A2E`
- L126 hex `#FFFFFF`
- L132 hex `#C9C9D4`
- L136 hex `#8B8B9E`
- L149 hex `#1A1A2E`
- L153 hex `#1A1A2E`
- L157 hex `#1A1A2E`
- L158 hex `#1A1A2E`
- L159 hex `#8B8B9E`
- L160 hex `#C9C9D4`
- L176 hex `#6B6B7D`
- L211 hex `#FFFFFF`
- L227 hex `#E2E1E9`
- L228 hex `#FFFFFF`
- L232 hex `#FFFFFF`
- L238 hex `#FFFFFF`
- L242 hex `#FFFFFF`
- L248 hex `#FFFFFF`

### src/components/dashboard/ForceCurvePostWorkout.tsx: 37
- L61 hex `#1e2d45`
- L67 hex `#4b6080`
- L76 hex `#4b6080`
- L81 hex `#6B6B7D`
- L141 hex `#FFFFFF`
- L147 hex `#C9C9D4`
- L150 hex `#8B8B9E`
- L154 hex `#ef4444`
- L159 hex `#f59e0b`
- L166 hex `#1A1A2E`
- L169 hex `#f59e0b`
- L169 hex `#ef4444`
- L175 hex `#1A1A2E`
- L176 hex `#f59e0b`
- L177 hex `#ef4444`
- L178 hex `#8B8B9E`
- L194 hex `#6B6B7D`
- L241 func `rgba(`
- L246 func `rgba(`
- L247 func `rgba(`
- L262 hex `#1A1A2E`
- L280 hex `#f59e0b`
- L280 hex `#ef4444`
- L280 hex `#ffffff`
- L308 hex `#FFFFFF`
- L318 hex `#E2E1E9`
- L319 hex `#FFFFFF`
- L322 hex `#f59e0b`
- L322 hex `#ef4444`
- L322 hex `#ffffff`
- L327 hex `#FFFFFF`
- L331 hex `#FFFFFF`
- L335 hex `#FFFFFF`
- L345 hex `#FFFFFF`
- L367 tw `accent-blue-500`
- L373 tw `border-yellow-700/40`
- L373 tw `hover:bg-yellow-900/30`

### src/components/dashboard/GlobalLeaderboard.tsx: 3
- L104 tw `text-yellow-500`
- L106 tw `text-gray-400`
- L108 tw `text-amber-600`

### src/components/dashboard/GoalsSection.tsx: 2
- L112 tw `text-green-600`
- L112 tw `dark:text-green-400`

### src/components/dashboard/HealthKitConnect.tsx: 2
- L6 hex `#FF3B30`
- L9 named `fill="white"`

### src/components/dashboard/Leaderboard.tsx: 4
- L78 tw `text-yellow-500`
- L80 tw `text-gray-400`
- L82 tw `text-amber-600`
- L115 tw `bg-yellow-500/10`

### src/components/dashboard/LeaderboardSection.tsx: 5
- L19 tw `text-emerald-600`
- L19 tw `bg-emerald-50`
- L19 tw `dark:bg-emerald-950/30`
- L19 tw `border-emerald-200`
- L19 tw `dark:border-emerald-900`

### src/components/dashboard/MealPlanTab.tsx: 20
- L232 tw `text-orange-500`
- L255 tw `text-red-500`
- L260 tw `text-amber-500`
- L265 tw `text-blue-500`
- L284 tw `text-green-500`
- L333 tw `text-red-500`
- L333 tw `fill-red-500`
- L351 tw `text-red-500`
- L351 tw `fill-red-500`
- L443 tw `text-red-500`
- L447 tw `text-amber-500`
- L451 tw `text-blue-500`
- L533 tw `text-red-500`
- L537 tw `text-amber-500`
- L541 tw `text-blue-500`
- L596 tw `text-red-500`
- L597 tw `text-amber-500`
- L598 tw `text-blue-500`
- L613 tw `text-red-500`
- L613 tw `fill-red-500`

### src/components/dashboard/MySubmissions.tsx: 3
- L29 tw `bg-green-500/10`
- L29 tw `text-green-600`
- L29 tw `border-green-500/20`

### src/components/dashboard/NotificationBell.tsx: 7
- L19 tw `text-blue-500`
- L20 tw `text-green-500`
- L21 tw `text-orange-500`
- L22 tw `text-purple-500`
- L143 tw `text-white/80`
- L143 tw `hover:text-white`
- L143 tw `hover:bg-white/10`

### src/components/dashboard/OrganizationSection.tsx: 22
- L390 tw `text-red-500`
- L390 tw `text-yellow-500`
- L390 tw `text-green-500`
- L537 tw `bg-blue-50`
- L537 tw `dark:bg-blue-950/20`
- L537 tw `border-blue-200`
- L537 tw `dark:border-blue-800`
- L537 tw `text-blue-700`
- L537 tw `dark:text-blue-300`
- L611 tw `text-amber-500`
- L659 tw `bg-amber-500`
- L722 tw `text-red-500`
- L747 tw `text-green-600`
- L759 tw `text-red-500`
- L817 tw `bg-green-500`
- L817 tw `bg-red-500`
- L817 tw `bg-yellow-500`
- L910 tw `text-amber-500`
- L920 tw `text-green-600`
- L922 tw `text-red-500`
- L1009 tw `text-red-500`
- L1018 tw `hover:text-red-500`

### src/components/dashboard/PercentileRankBadge.tsx: 6
- L41 tw `text-green-600`
- L41 tw `bg-green-500/10`
- L41 tw `border-green-500/20`
- L42 tw `text-yellow-600`
- L42 tw `bg-yellow-500/10`
- L42 tw `border-yellow-500/20`

### src/components/dashboard/PerformanceSection.tsx: 15
- L264 tw `text-green-500`
- L266 tw `text-red-500`
- L406 tw `text-yellow-500`
- L418 tw `bg-yellow-500/20`
- L418 tw `text-yellow-600`
- L419 tw `text-yellow-500`
- L448 tw `text-green-500`
- L448 tw `text-red-500`
- L511 tw `text-green-500`
- L511 tw `text-red-500`
- L652 tw `text-green-500`
- L652 tw `text-red-500`
- L679 tw `text-blue-400`
- L680 tw `text-green-400`
- L687 func `hsl(`

### src/components/dashboard/PostWorkoutScreen.tsx: 1
- L9 hex `#1a1a2e`

### src/components/dashboard/PrintableWeeklyPlan.tsx: 14
- L31 tw `bg-green-100`
- L31 tw `text-green-800`
- L32 tw `bg-blue-100`
- L32 tw `text-blue-800`
- L33 tw `bg-red-100`
- L33 tw `text-red-800`
- L39 tw `bg-green-100`
- L39 tw `text-green-900`
- L40 tw `bg-blue-100`
- L40 tw `text-blue-900`
- L41 tw `bg-yellow-100`
- L41 tw `text-yellow-900`
- L42 tw `bg-red-100`
- L42 tw `text-red-900`

### src/components/dashboard/PublicProfileSection.tsx: 11
- L186 tw `border-green-200`
- L186 tw `dark:border-green-800`
- L186 tw `bg-green-50/50`
- L186 tw `dark:bg-green-950/20`
- L191 tw `text-green-600`
- L191 tw `text-green-700`
- L191 tw `dark:text-green-400`
- L260 tw `text-yellow-500`
- L341 tw `text-pink-500`
- L345 tw `text-sky-500`
- L349 tw `text-red-500`

### src/components/dashboard/RacePaceBoat.tsx: 4
- L127 tw `text-green-600`
- L127 tw `border-green-500/30`
- L159 tw `bg-green-500/60`
- L174 tw `text-green-600`

### src/components/dashboard/RaceSection.tsx: 46
- L83 hex `#4ade80`
- L83 hex `#60a5fa`
- L83 hex `#f87171`
- L83 hex `#fbbf24`
- L83 hex `#a78bfa`
- L83 hex `#fb923c`
- L83 hex `#34d399`
- L83 hex `#e879f9`
- L563 tw `border-green-400/50`
- L567 tw `bg-green-600`
- L567 tw `hover:bg-green-700`
- L605 tw `text-green-300`
- L607 tw `text-green-500`
- L634 tw `bg-blue-400`
- L634 tw `bg-gray-500`
- L705 tw `text-green-300`
- L706 tw `text-green-500`
- L728 hex `#1f2937`
- L734 hex `#6b7280`
- L735 hex `#374151`
- L741 hex `#6b7280`
- L742 hex `#374151`
- L747 hex `#111827`
- L747 hex `#374151`
- L793 tw `text-blue-400`
- L815 tw `bg-blue-900/50`
- L815 tw `text-blue-300`
- L815 tw `border-blue-700/50`
- L829 tw `text-green-300`
- L848 tw `bg-green-600`
- L848 tw `hover:bg-green-700`
- L878 tw `bg-green-500/5`
- L878 tw `border-amber-500/40`
- L878 tw `bg-amber-500/5`
- L882 tw `bg-amber-400`
- L884 tw `text-green-600`
- L884 tw `text-amber-600`
- L884 tw `dark:text-amber-400`
- L884 dark `dark:text-[rgb`
- L971 tw `text-amber-600`
- L971 tw `dark:text-amber-400`
- L982 tw `text-blue-500`
- L996 tw `bg-blue-600`
- L996 tw `hover:bg-blue-700`
- L1003 tw `text-amber-600`
- L1003 tw `dark:text-amber-400`

### src/components/dashboard/RecoveryDashboard.tsx: 92
- L74 hex `#1A1A2E`
- L75 hex `#10b981`
- L76 hex `#f59e0b`
- L77 hex `#ef4444`
- L78 hex `#8b5cf6`
- L79 hex `#06b6d4`
- L95 tw `text-white/40`
- L103 tw `text-amber-400`
- L104 tw `text-white`
- L105 tw `text-white/50`
- L107 tw `bg-amber-500`
- L107 tw `hover:bg-amber-600`
- L107 tw `text-white`
- L115 hex `#10b981`
- L115 hex `#f59e0b`
- L115 hex `#ef4444`
- L123 tw `text-white/50`
- L126 tw `text-white/40`
- L132 func `rgba(`
- L151 tw `text-white/40`
- L152 tw `bg-white/10`
- L158 tw `text-white/40`
- L183 tw `text-blue-500`
- L184 tw `text-cyan-500`
- L185 tw `text-purple-500`
- L186 tw `text-orange-500`
- L194 tw `border-green-200`
- L194 tw `bg-green-50`
- L194 tw `dark:border-green-800`
- L194 tw `dark:bg-green-900/20`
- L194 tw `text-green-700`
- L194 tw `dark:text-green-400`
- L200 tw `text-green-500`
- L315 tw `border-l-amber-500`
- L315 tw `bg-amber-50`
- L315 tw `dark:bg-amber-900/10`
- L315 tw `border-l-blue-500`
- L315 tw `bg-blue-50`
- L315 tw `dark:bg-blue-900/10`
- L315 tw `border-l-green-500`
- L315 tw `bg-green-50`
- L315 tw `dark:bg-green-900/10`
- L317 tw `text-amber-500`
- L317 tw `text-blue-500`
- L317 tw `text-green-500`
- L341 func `rgba(`
- L345 func `rgba(`
- L437 func `rgba(`
- L486 func `rgba(`
- L490 func `rgba(`
- L611 tw `text-amber-500`
- L611 tw `text-green-500`
- L622 tw `border-l-amber-500`
- L622 tw `bg-amber-50`
- L622 tw `dark:bg-amber-900/10`
- L624 tw `text-amber-500`
- L638 func `rgba(`
- L642 func `rgba(`
- L781 tw `text-amber-400`
- L782 tw `text-white`
- L785 tw `text-white/60`
- L785 tw `hover:text-white`
- L785 tw `hover:bg-white/10`
- L791 tw `text-white/80`
- L792 tw `text-white/30`
- L796 tw `text-white/40`
- L798 tw `bg-white/10`
- L798 tw `hover:bg-white/20`
- L798 tw `text-white`
- L811 tw `text-blue-400`
- L812 tw `text-white`
- L815 tw `text-white/60`
- L815 tw `hover:text-white`
- L815 tw `hover:bg-white/10`
- L821 tw `text-white/80`
- L822 tw `text-white/30`
- L826 tw `text-white/40`
- L828 tw `bg-white/10`
- L828 tw `hover:bg-white/20`
- L828 tw `text-white`
- L845 func `rgba(`
- L849 func `rgba(`
- L867 func `rgba(`
- L871 func `rgba(`
- L1177 hex `#e63946`
- L1178 hex `#e63946`
- L1188 tw `border-l-amber-500`
- L1188 tw `bg-amber-50`
- L1188 tw `dark:bg-amber-900/10`
- L1190 tw `text-amber-500`
- L1192 tw `text-amber-600`
- L1192 tw `dark:text-amber-400`

### src/components/dashboard/RecoverySection.tsx: 17
- L26 tw `bg-green-200`
- L26 tw `dark:bg-green-900`
- L27 tw `bg-yellow-200`
- L27 tw `dark:bg-yellow-800`
- L28 tw `bg-orange-200`
- L28 tw `dark:bg-orange-800`
- L29 tw `bg-red-300`
- L29 tw `dark:bg-red-800`
- L30 tw `bg-red-500`
- L30 tw `dark:bg-red-700`
- L105 tw `bg-amber-50`
- L105 tw `dark:bg-amber-950/30`
- L105 tw `border-amber-200`
- L105 tw `dark:border-amber-800`
- L105 tw `text-amber-800`
- L105 tw `dark:text-amber-400`
- L112 tw `text-red-500`

### src/components/dashboard/RecruitEmailSection.tsx: 14
- L51 tw `bg-emerald-500/15`
- L51 tw `text-emerald-700`
- L51 tw `dark:text-emerald-400`
- L51 tw `border-emerald-500/30`
- L52 tw `bg-amber-500/15`
- L52 tw `text-amber-700`
- L52 tw `dark:text-amber-400`
- L52 tw `border-amber-500/30`
- L211 tw `bg-amber-500/10`
- L211 tw `border-amber-500/20`
- L212 tw `text-amber-600`
- L212 tw `dark:text-amber-400`
- L213 tw `text-amber-700`
- L213 tw `dark:text-amber-400`

### src/components/dashboard/RecruitingProfileSection.tsx: 6
- L294 tw `border-green-200`
- L294 tw `dark:border-green-800`
- L294 tw `bg-green-50/50`
- L294 tw `dark:bg-green-950/20`
- L298 tw `text-green-600`
- L341 tw `text-red-500`

### src/components/dashboard/RecruitmentSection.tsx: 36
- L78 tw `bg-emerald-500/15`
- L78 tw `text-emerald-700`
- L78 tw `dark:text-emerald-400`
- L78 tw `border-emerald-500/30`
- L84 tw `bg-amber-500/15`
- L84 tw `text-amber-700`
- L84 tw `dark:text-amber-400`
- L84 tw `border-amber-500/30`
- L90 tw `bg-orange-500/15`
- L90 tw `text-orange-700`
- L90 tw `dark:text-orange-400`
- L90 tw `border-orange-500/30`
- L96 tw `bg-red-500/15`
- L96 tw `text-red-700`
- L96 tw `dark:text-red-400`
- L96 tw `border-red-500/30`
- L104 tw `text-emerald-600`
- L104 tw `dark:text-emerald-400`
- L105 tw `bg-emerald-500/10`
- L110 tw `text-amber-600`
- L110 tw `dark:text-amber-400`
- L111 tw `bg-amber-500/10`
- L116 tw `text-orange-600`
- L116 tw `dark:text-orange-400`
- L117 tw `bg-orange-500/10`
- L122 tw `text-red-600`
- L122 tw `dark:text-red-400`
- L123 tw `bg-red-500/10`
- L573 tw `bg-amber-500/10`
- L573 tw `border-amber-500/20`
- L574 tw `text-amber-600`
- L574 tw `dark:text-amber-400`
- L576 tw `text-amber-700`
- L576 tw `dark:text-amber-300`
- L579 tw `text-amber-600/80`
- L579 tw `dark:text-amber-400/80`

### src/components/dashboard/ReferralSection.tsx: 19
- L84 tw `text-white`
- L86 tw `text-white`
- L92 tw `text-white/70`
- L97 tw `bg-white/10`
- L97 tw `border-white/20`
- L97 tw `text-white/80`
- L102 tw `text-white`
- L116 tw `bg-white/10`
- L118 tw `text-white`
- L119 tw `text-white/50`
- L146 tw `bg-green-100`
- L146 tw `text-green-700`
- L165 hex `#f59e0b`
- L179 hex `#f59e0b`
- L179 tw `text-white`
- L180 tw `bg-gray-300`
- L180 tw `text-gray-700`
- L181 tw `bg-amber-600`
- L181 tw `text-white`

### src/components/dashboard/SplitCalculator.tsx: 6
- L168 tw `bg-green-500/10`
- L168 tw `text-green-600`
- L168 tw `border-green-500/20`
- L170 tw `bg-orange-500/10`
- L170 tw `text-orange-600`
- L170 tw `border-orange-500/20`

### src/components/dashboard/StreakWidget.tsx: 10
- L69 tw `border-orange-500/30`
- L73 tw `text-orange-400`
- L76 tw `text-white`
- L77 tw `text-orange-400`
- L79 tw `text-white/50`
- L84 tw `text-white/60`
- L88 tw `text-white`
- L103 tw `bg-orange-400`
- L103 tw `bg-white/10`
- L108 tw `text-white/30`

### src/components/dashboard/StrengthProgramSection.tsx: 17
- L167 tw `bg-green-500`
- L168 tw `bg-yellow-500`
- L169 tw `bg-red-500`
- L169 tw `bg-blue-400`
- L249 tw `bg-blue-50`
- L249 tw `dark:bg-blue-950/30`
- L250 tw `text-blue-500`
- L251 tw `text-blue-700`
- L251 tw `dark:text-blue-300`
- L298 tw `bg-amber-50`
- L298 tw `dark:bg-amber-950/20`
- L298 tw `border-amber-200`
- L298 tw `dark:border-amber-800`
- L299 tw `text-amber-700`
- L299 tw `dark:text-amber-400`
- L300 tw `text-amber-700`
- L300 tw `dark:text-amber-300`

### src/components/dashboard/TeamAnalytics.tsx: 15
- L40 tw `text-yellow-500`
- L42 tw `text-gray-400`
- L44 tw `text-amber-600`
- L204 tw `bg-green-500/5`
- L204 tw `border-green-500/20`
- L205 tw `text-green-600`
- L212 tw `bg-blue-500/5`
- L212 tw `border-blue-500/20`
- L213 tw `text-blue-600`
- L220 tw `bg-amber-500/5`
- L220 tw `border-amber-500/20`
- L221 tw `text-amber-600`
- L251 tw `bg-yellow-500/10`
- L275 tw `text-green-500`
- L277 tw `text-blue-500`

### src/components/dashboard/TeamWorkoutPlanSection.tsx: 16
- L24 tw `bg-green-500/20`
- L24 tw `text-green-700`
- L24 tw `border-green-500/30`
- L25 tw `bg-blue-500/20`
- L25 tw `text-blue-700`
- L25 tw `border-blue-500/30`
- L26 tw `bg-yellow-500/20`
- L26 tw `text-yellow-700`
- L26 tw `border-yellow-500/30`
- L27 tw `bg-red-500/20`
- L27 tw `text-red-700`
- L27 tw `border-red-500/30`
- L189 tw `bg-yellow-500/10`
- L189 tw `border-yellow-500/30`
- L189 tw `text-yellow-700`
- L189 tw `dark:text-yellow-400`

### src/components/dashboard/TimeVerificationAdmin.tsx: 1
- L222 tw `text-green-500`

### src/components/dashboard/TodaysWorkouts.tsx: 23
- L52 tw `bg-green-500/20`
- L52 tw `text-green-700`
- L52 tw `dark:text-green-400`
- L52 tw `border-green-500/30`
- L53 tw `bg-blue-500/20`
- L53 tw `text-blue-700`
- L53 tw `dark:text-blue-400`
- L53 tw `border-blue-500/30`
- L54 tw `bg-yellow-500/20`
- L54 tw `text-yellow-700`
- L54 tw `dark:text-yellow-400`
- L54 tw `border-yellow-500/30`
- L55 tw `bg-red-500/20`
- L55 tw `text-red-700`
- L55 tw `dark:text-red-400`
- L55 tw `border-red-500/30`
- L186 tw `border-yellow-500/30`
- L186 tw `bg-yellow-500/5`
- L188 tw `text-yellow-600`
- L413 tw `text-purple-500`
- L433 tw `text-blue-500`
- L449 tw `text-blue-500`
- L551 tw `text-orange-500`

### src/components/dashboard/WeeklyChallengeSection.tsx: 18
- L64 tw `bg-blue-500/10`
- L64 tw `text-blue-600`
- L64 tw `border-blue-500/20`
- L65 tw `bg-orange-500/10`
- L65 tw `text-orange-600`
- L65 tw `border-orange-500/20`
- L66 tw `bg-purple-500/10`
- L66 tw `text-purple-600`
- L66 tw `border-purple-500/20`
- L67 tw `bg-green-500/10`
- L67 tw `text-green-600`
- L67 tw `border-green-500/20`
- L68 tw `bg-red-500/10`
- L68 tw `text-red-600`
- L68 tw `border-red-500/20`
- L69 tw `bg-cyan-500/10`
- L69 tw `text-cyan-600`
- L69 tw `border-cyan-500/20`

### src/components/dashboard/WhoopConnectSection.tsx: 1
- L242 tw `text-green-500`

### src/components/dashboard/WhoopSection.tsx: 24
- L20 hex `#6b7280`
- L21 hex `#10b981`
- L22 hex `#f59e0b`
- L23 hex `#ef4444`
- L27 hex `#6b7280`
- L28 hex `#10b981`
- L29 hex `#f59e0b`
- L30 hex `#ef4444`
- L35 tw `text-green-500`
- L36 tw `text-red-400`
- L47 func `rgba(`
- L222 tw `bg-black/8`
- L254 tw `text-green-500`
- L255 tw `text-red-400`
- L280 func `rgba(`
- L283 hex `#9ca3af`
- L293 hex `#10b981`
- L303 hex `#6B6B7D`
- L309 hex `#e5e7eb`
- L309 func `rgba(`
- L315 hex `#10b981`
- L315 hex `#10b981`
- L319 hex `#1A1A2E`
- L319 hex `#1A1A2E`

### src/components/dashboard/WorkoutFeedback.tsx: 17
- L21 tw `bg-green-500/20`
- L21 tw `text-green-700`
- L21 tw `border-green-500/30`
- L22 tw `bg-blue-500/20`
- L22 tw `text-blue-700`
- L22 tw `border-blue-500/30`
- L23 tw `bg-yellow-500/20`
- L23 tw `text-yellow-700`
- L23 tw `border-yellow-500/30`
- L24 tw `bg-orange-500/20`
- L24 tw `text-orange-700`
- L24 tw `border-orange-500/30`
- L65 tw `text-green-600`
- L71 tw `text-green-600`
- L82 tw `text-blue-600`
- L88 tw `text-blue-600`
- L99 tw `text-yellow-600`

### src/components/dashboard/WorkoutPlanSection.tsx: 82
- L113 tw `bg-green-500/20`
- L113 tw `text-green-700`
- L113 tw `border-green-500/30`
- L114 tw `bg-blue-500/20`
- L114 tw `text-blue-700`
- L114 tw `border-blue-500/30`
- L115 tw `bg-yellow-500/20`
- L115 tw `text-yellow-700`
- L115 tw `border-yellow-500/30`
- L116 tw `bg-red-500/20`
- L116 tw `text-red-700`
- L116 tw `border-red-500/30`
- L282 tw `bg-white`
- L316 tw `bg-white`
- L325 tw `bg-blue-500/10`
- L325 tw `border-blue-500/20`
- L325 tw `text-blue-700`
- L325 tw `dark:text-blue-400`
- L403 tw `text-green-600`
- L403 tw `dark:text-green-400`
- L404 tw `text-yellow-600`
- L404 tw `dark:text-yellow-400`
- L405 tw `text-blue-600`
- L405 tw `dark:text-blue-400`
- L421 tw `text-green-600`
- L421 tw `dark:text-green-400`
- L438 tw `text-blue-600`
- L438 tw `dark:text-blue-400`
- L446 tw `border-purple-500/30`
- L448 tw `text-purple-600`
- L491 tw `bg-orange-500/20`
- L491 tw `text-orange-700`
- L491 tw `border-orange-500/30`
- L509 tw `text-green-600`
- L509 tw `dark:text-green-400`
- L510 tw `text-yellow-600`
- L511 tw `text-blue-600`
- L511 tw `dark:text-blue-400`
- L566 tw `bg-green-500/20`
- L566 tw `text-green-700`
- L566 tw `border-green-500/30`
- L801 tw `bg-blue-500/10`
- L801 tw `border-blue-500/30`
- L802 tw `text-blue-600`
- L803 tw `text-blue-700`
- L803 tw `dark:text-blue-400`
- L809 tw `bg-amber-500/10`
- L809 tw `border-amber-500/30`
- L810 tw `text-amber-600`
- L812 tw `text-amber-700`
- L812 tw `dark:text-amber-400`
- L1121 tw `bg-blue-500`
- L1122 tw `bg-orange-500`
- L1123 tw `bg-purple-500`
- L1136 tw `bg-blue-100`
- L1136 tw `text-blue-800`
- L1136 tw `bg-blue-900/40`
- L1136 tw `text-blue-300`
- L1136 tw `bg-blue-200`
- L1137 tw `bg-orange-100`
- L1137 tw `text-orange-800`
- L1137 tw `bg-orange-900/40`
- L1137 tw `text-orange-300`
- L1137 tw `bg-orange-200`
- L1138 tw `bg-purple-100`
- L1138 tw `text-purple-800`
- L1138 tw `bg-purple-900/40`
- L1138 tw `text-purple-300`
- L1138 tw `bg-purple-200`
- L1162 tw `bg-orange-500/20`
- L1162 tw `text-orange-700`
- L1162 tw `border-orange-500/30`
- L1167 tw `bg-green-500/20`
- L1167 tw `text-green-700`
- L1167 tw `border-green-500/30`
- L1198 tw `text-amber-600`
- L1198 tw `dark:text-amber-400`
- L1487 tw `bg-yellow-500/10`
- L1487 tw `border-yellow-500/30`
- L1487 tw `text-yellow-700`
- L1487 tw `dark:text-yellow-400`
- L1527 tw `text-green-600`

### src/components/dashboard/WorkoutShareCard.tsx: 28
- L55 hex `#1A1A2E`
- L61 func `rgba(`
- L69 hex `#ffffff`
- L84 hex `#ffffff`
- L87 func `rgba(`
- L92 func `rgba(`
- L96 hex `#ffffff`
- L106 hex `#ffffff`
- L108 hex `#1A1A2E`
- L113 func `rgba(`
- L119 func `rgba(`
- L156 func `rgba(`
- L158 func `rgba(`
- L163 func `rgba(`
- L167 hex `#ffffff`
- L183 func `rgba(`
- L195 func `rgba(`
- L197 func `rgba(`
- L202 func `rgba(`
- L206 hex `#ffffff`
- L216 func `rgba(`
- L222 func `rgba(`
- L231 func `rgba(`
- L233 hex `#10b981`
- L240 func `rgba(`
- L249 hex `#ffffff`
- L309 hex `#1A1A2E`
- L326 tw `text-white/40`

### src/components/dashboard/calculators/CalculatorsSection.tsx: 104
- L451 tw `text-green-600`
- L453 tw `text-yellow-600`
- L454 tw `text-red-500`
- L627 tw `bg-green-500/5`
- L627 tw `border-green-500/20`
- L629 tw `text-green-600`
- L634 tw `bg-orange-500/5`
- L634 tw `border-orange-500/20`
- L636 tw `text-orange-600`
- L663 tw `text-green-600`
- L669 tw `text-green-500`
- L676 tw `text-orange-600`
- L682 tw `text-orange-500`
- L698 tw `bg-yellow-500/10`
- L698 tw `border-yellow-500/20`
- L699 tw `text-yellow-600`
- L827 tw `text-green-600`
- L827 tw `text-red-500`
- L842 tw `text-green-600`
- L842 tw `text-red-500`
- L851 tw `bg-yellow-500/10`
- L851 tw `border-yellow-500/20`
- L1068 tw `bg-blue-500/10`
- L1068 tw `text-blue-700`
- L1068 tw `border-blue-500/20`
- L1077 tw `bg-cyan-500/10`
- L1077 tw `text-cyan-700`
- L1077 tw `border-cyan-500/20`
- L1086 tw `bg-green-500/10`
- L1086 tw `text-green-700`
- L1086 tw `border-green-500/20`
- L1095 tw `bg-yellow-500/10`
- L1095 tw `text-yellow-700`
- L1095 tw `border-yellow-500/20`
- L1104 tw `bg-orange-500/10`
- L1104 tw `text-orange-700`
- L1104 tw `border-orange-500/20`
- L1113 tw `bg-red-500/10`
- L1113 tw `text-red-700`
- L1113 tw `border-red-500/20`
- L1365 tw `bg-green-500/10`
- L1365 tw `border-green-500/20`
- L1367 tw `bg-orange-500/10`
- L1367 tw `border-orange-500/20`
- L1368 tw `bg-blue-500/10`
- L1368 tw `border-blue-500/20`
- L1375 tw `text-green-600`
- L1377 tw `text-orange-600`
- L1378 tw `text-blue-600`
- L1393 tw `bg-green-500/10`
- L1393 tw `border-green-500/20`
- L1393 tw `text-green-800`
- L1395 tw `bg-orange-500/10`
- L1395 tw `border-orange-500/20`
- L1395 tw `text-orange-800`
- L1396 tw `bg-blue-500/10`
- L1396 tw `border-blue-500/20`
- L1396 tw `text-blue-800`
- L1687 tw `bg-yellow-500/10`
- L1687 tw `border-yellow-500/20`
- L1718 tw `text-purple-600`
- L1719 tw `text-blue-600`
- L1720 tw `text-cyan-600`
- L1721 tw `text-green-600`
- L1722 tw `text-yellow-600`
- L1727 tw `text-purple-600`
- L1728 tw `text-blue-600`
- L1729 tw `text-cyan-600`
- L1730 tw `text-green-600`
- L1731 tw `text-yellow-600`
- L2119 tw `bg-red-500/10`
- L2119 tw `border-red-500/20`
- L2120 tw `text-red-500`
- L2121 tw `text-red-700`
- L2159 tw `bg-blue-500/10`
- L2159 tw `border-blue-500/20`
- L2160 tw `text-blue-700`
- L2318 tw `text-white`
- L2320 tw `text-green-400`
- L2321 tw `text-yellow-400`
- L2322 tw `text-red-400`
- L2329 tw `text-white`
- L2339 tw `bg-white/10`
- L2339 tw `border-white/20`
- L2339 tw `text-white`
- L2339 tw `placeholder:text-white/40`
- L2339 tw `focus:border-white/50`
- L2342 tw `text-white/40`
- L2351 tw `bg-white/10`
- L2351 tw `text-white`
- L2351 tw `active:bg-white/20`
- L2359 tw `bg-white/10`
- L2359 tw `text-white`
- L2359 tw `active:bg-white/20`
- L2374 func `rgba(`
- L2374 func `rgba(`
- L2375 func `rgba(`
- L2381 tw `text-white`
- L2393 tw `text-white/50`
- L2404 tw `text-white/30`
- L2407 tw `bg-white/10`
- L2407 tw `text-white/70`
- L2416 tw `text-white/30`
- L2671 tw `text-white`

### src/components/dashboard/coaches-hub/AthleteRecruitCard.tsx: 8
- L38 tw `bg-green-100`
- L38 tw `text-green-800`
- L38 tw `dark:bg-green-900/30`
- L38 tw `dark:text-green-400`
- L39 tw `bg-blue-100`
- L39 tw `text-blue-800`
- L39 tw `dark:bg-blue-900/30`
- L39 tw `dark:text-blue-400`

### src/components/dashboard/coaches-hub/ContactHistorySection.tsx: 8
- L12 tw `bg-green-100`
- L12 tw `text-green-800`
- L12 tw `dark:bg-green-900/30`
- L12 tw `dark:text-green-400`
- L13 tw `bg-red-100`
- L13 tw `text-red-800`
- L13 tw `dark:bg-red-900/30`
- L13 tw `dark:text-red-400`

### src/components/dashboard/coaches-hub/RecruitFilterPanel.tsx: 1
- L72 tw `text-white`

### src/components/dashboard/coaches-hub/RecruitingBoard.tsx: 10
- L15 tw `bg-blue-100`
- L15 tw `dark:bg-blue-900/30`
- L16 tw `bg-yellow-100`
- L16 tw `dark:bg-yellow-900/30`
- L17 tw `bg-orange-100`
- L17 tw `dark:bg-orange-900/30`
- L18 tw `bg-green-100`
- L18 tw `dark:bg-green-900/30`
- L19 tw `bg-red-100`
- L19 tw `dark:bg-red-900/30`

### src/components/dashboard/forum/ForumCategoryList.tsx: 2
- L71 tw `text-orange-500`
- L83 hex `#3b82f6`

### src/components/dashboard/tabs/MoreTab.tsx: 1
- L57 hex `#1A1A2E`

### src/components/dashboard/tabs/types.ts: 1
- L27 hex `#1A1A2E`

### src/components/dashboard/team-optimization/AthleteErgAssignment.tsx: 31
- L202 tw `bg-green-500/20`
- L203 tw `text-green-400`
- L278 tw `text-yellow-400`
- L280 tw `text-blue-400`
- L293 tw `text-blue-400`
- L383 tw `bg-green-500/20`
- L383 tw `text-green-400`
- L383 tw `border-green-500/30`
- L384 tw `bg-red-500/20`
- L384 tw `text-red-400`
- L384 tw `border-red-500/30`
- L385 tw `bg-gray-500/20`
- L385 tw `text-gray-400`
- L385 tw `border-gray-500/30`
- L386 tw `bg-yellow-500/20`
- L386 tw `text-yellow-400`
- L386 tw `border-yellow-500/30`
- L403 tw `bg-yellow-500/10`
- L403 tw `border-yellow-500/20`
- L404 tw `text-yellow-400`
- L405 tw `text-yellow-400`
- L437 tw `text-yellow-400`
- L449 tw `text-blue-400`
- L456 tw `text-blue-400`
- L484 tw `bg-gray-500/10`
- L484 tw `border-gray-500/20`
- L484 tw `text-gray-400`
- L506 tw `text-blue-400`
- L519 func `rgba(`
- L524 hex `#60a5fa`
- L526 hex `#ffffff80`

### src/components/dashboard/team-optimization/AthleteTeamTab.tsx: 16
- L205 tw `bg-green-500/10`
- L205 tw `text-green-700`
- L205 tw `border-green-500/30`
- L206 tw `bg-red-500/10`
- L206 tw `text-red-700`
- L206 tw `border-red-500/30`
- L225 tw `bg-green-600`
- L225 tw `hover:bg-green-700`
- L225 tw `text-white`
- L236 tw `bg-red-600`
- L236 tw `hover:bg-red-700`
- L236 tw `text-white`
- L317 tw `bg-white/20`
- L317 tw `border-white/30`
- L360 tw `bg-green-500`
- L361 tw `bg-red-500`

### src/components/dashboard/team-optimization/AthleteTeamsView.tsx: 20
- L76 tw `bg-amber-500`
- L76 tw `text-white`
- L77 tw `bg-blue-600`
- L77 tw `text-white`
- L284 tw `border-white/10`
- L290 tw `border-white`
- L290 tw `text-white`
- L291 tw `text-white/50`
- L291 tw `hover:text-white/80`
- L301 tw `border-white`
- L301 tw `text-white`
- L302 tw `text-white/50`
- L302 tw `hover:text-white/80`
- L311 tw `border-white/10`
- L322 tw `border-white`
- L322 tw `text-white`
- L323 tw `text-white/50`
- L323 tw `hover:text-white/80`
- L329 tw `bg-red-500`
- L329 tw `text-white`

### src/components/dashboard/team-optimization/AttendancePrompt.tsx: 16
- L123 tw `border-amber-400/50`
- L123 tw `bg-amber-50/30`
- L123 tw `dark:bg-amber-950/20`
- L130 tw `bg-white/50`
- L130 tw `dark:bg-black/20`
- L138 tw `bg-green-600`
- L138 tw `hover:bg-green-700`
- L138 tw `text-white`
- L147 tw `border-red-400`
- L147 tw `text-red-600`
- L147 tw `hover:bg-red-50`
- L147 tw `dark:hover:bg-red-950/30`
- L156 tw `border-yellow-400`
- L156 tw `text-yellow-600`
- L156 tw `hover:bg-yellow-50`
- L156 tw `dark:hover:bg-yellow-950/30`

### src/components/dashboard/team-optimization/BoatLineupBuilder.tsx: 16
- L39 tw `bg-green-500`
- L40 tw `bg-red-500`
- L41 tw `bg-yellow-400`
- L42 tw `bg-gray-400`
- L602 tw `bg-blue-600`
- L602 tw `text-white`
- L607 tw `bg-green-600`
- L607 tw `text-white`
- L633 tw `text-green-500`
- L634 tw `text-red-500`
- L635 tw `text-yellow-500`
- L636 tw `text-gray-400`
- L661 tw `text-amber-500`
- L777 tw `text-amber-600`
- L777 tw `bg-amber-50`
- L777 tw `dark:bg-amber-950/30`

### src/components/dashboard/team-optimization/BoatPerformanceHistory.tsx: 4
- L282 tw `bg-green-100`
- L282 tw `text-green-800`
- L282 tw `dark:bg-green-900/40`
- L282 tw `dark:text-green-300`

### src/components/dashboard/team-optimization/CoachAIAssistant.tsx: 18
- L11 tw `bg-amber-100`
- L11 tw `dark:bg-amber-950/40`
- L11 tw `text-amber-700`
- L11 tw `dark:text-amber-400`
- L11 tw `border-amber-200`
- L11 tw `dark:border-amber-800`
- L171 tw `text-purple-500`
- L189 tw `bg-amber-50`
- L189 tw `dark:bg-amber-950/20`
- L189 tw `border-amber-200`
- L189 tw `dark:border-amber-800`
- L190 tw `text-amber-600`
- L191 tw `text-amber-700`
- L191 tw `dark:text-amber-400`
- L225 tw `bg-purple-100`
- L225 tw `dark:bg-purple-950/40`
- L226 tw `text-purple-600`
- L233 tw `text-white`

### src/components/dashboard/team-optimization/CoachManagement.tsx: 8
- L23 tw `bg-blue-700`
- L23 tw `text-white`
- L24 tw `bg-blue-400`
- L24 tw `text-white`
- L25 tw `bg-gray-500`
- L25 tw `text-white`
- L145 tw `bg-blue-700`
- L145 tw `text-white`

### src/components/dashboard/team-optimization/CoxRatings.tsx: 8
- L33 tw `text-amber-400`
- L33 tw `hover:text-amber-300`
- L100 tw `fill-amber-400`
- L100 tw `text-amber-400`
- L112 tw `border-amber-200`
- L112 tw `dark:border-amber-800`
- L150 tw `fill-amber-400`
- L150 tw `text-amber-400`

### src/components/dashboard/team-optimization/CoxswainErgLogger.tsx: 1
- L193 tw `text-blue-400`

### src/components/dashboard/team-optimization/DirectMessages.tsx: 27
- L33 tw `bg-blue-50`
- L33 tw `dark:bg-blue-950/30`
- L33 tw `border-blue-200`
- L33 tw `dark:border-blue-800`
- L34 tw `text-blue-600`
- L34 tw `dark:text-blue-400`
- L35 tw `text-blue-700`
- L35 tw `dark:text-blue-300`
- L339 tw `text-blue-600`
- L339 tw `dark:text-blue-400`
- L352 tw `bg-blue-50`
- L352 tw `dark:bg-blue-950/20`
- L352 tw `border-blue-200`
- L352 tw `dark:border-blue-800`
- L352 tw `text-blue-700`
- L352 tw `dark:text-blue-300`
- L358 tw `bg-amber-50`
- L358 tw `dark:bg-amber-950/20`
- L358 tw `border-amber-300`
- L358 tw `dark:border-amber-700`
- L358 tw `text-amber-700`
- L358 tw `dark:text-amber-300`
- L539 tw `text-blue-600`
- L539 tw `border-blue-300`
- L560 tw `text-blue-500`
- L565 tw `text-amber-600`
- L565 tw `dark:text-amber-400`

### src/components/dashboard/team-optimization/ErgAssignmentResults.tsx: 42
- L18 tw `bg-green-500/20`
- L18 tw `text-green-400`
- L18 tw `border-green-500/30`
- L19 tw `bg-yellow-500/20`
- L19 tw `text-yellow-400`
- L19 tw `border-yellow-500/30`
- L20 tw `bg-red-500/20`
- L20 tw `text-red-400`
- L20 tw `border-red-500/30`
- L21 tw `bg-gray-500/20`
- L21 tw `text-gray-400`
- L21 tw `border-gray-500/30`
- L27 tw `text-green-400`
- L28 tw `text-yellow-400`
- L29 tw `text-red-400`
- L254 hex `#60a5fa`
- L254 hex `#34d399`
- L254 hex `#f59e0b`
- L254 hex `#f87171`
- L254 hex `#a78bfa`
- L254 hex `#fb923c`
- L254 hex `#38bdf8`
- L254 hex `#4ade80`
- L267 tw `text-red-400`
- L325 tw `bg-blue-500/10`
- L325 tw `text-blue-400`
- L325 tw `border-blue-500/20`
- L330 tw `bg-green-500/10`
- L330 tw `text-green-400`
- L330 tw `border-green-500/20`
- L333 tw `bg-purple-500/10`
- L333 tw `text-purple-400`
- L333 tw `border-purple-500/20`
- L343 tw `bg-green-500/70`
- L343 tw `bg-yellow-400/70`
- L343 tw `bg-red-500/70`
- L373 tw `text-blue-400`
- L376 tw `text-green-400`
- L376 tw `text-yellow-400`
- L439 tw `text-white`
- L450 func `rgba(`
- L475 hex `#ffffff`

### src/components/dashboard/team-optimization/ErgAssignments.tsx: 17
- L25 tw `bg-green-500/20`
- L25 tw `text-green-400`
- L25 tw `border-green-500/30`
- L26 tw `bg-yellow-500/20`
- L26 tw `text-yellow-400`
- L26 tw `border-yellow-500/30`
- L27 tw `bg-red-500/20`
- L27 tw `text-red-400`
- L27 tw `border-red-500/30`
- L28 tw `bg-gray-500/20`
- L28 tw `text-gray-400`
- L28 tw `border-gray-500/30`
- L217 tw `bg-blue-500/10`
- L217 tw `text-blue-400`
- L217 tw `border-blue-500/20`
- L233 tw `text-blue-400`
- L244 tw `text-yellow-400`

### src/components/dashboard/team-optimization/LineupHistory.tsx: 58
- L28 tw `bg-green-500/20`
- L28 tw `text-green-700`
- L28 tw `border-green-300`
- L28 tw `dark:text-green-400`
- L29 tw `bg-yellow-500/20`
- L29 tw `text-yellow-700`
- L29 tw `border-yellow-300`
- L29 tw `dark:text-yellow-400`
- L30 tw `bg-red-500/20`
- L30 tw `text-red-700`
- L30 tw `border-red-300`
- L30 tw `dark:text-red-400`
- L35 tw `text-green-600`
- L36 tw `text-red-600`
- L55 tw `text-amber-500`
- L130 tw `bg-black`
- L516 tw `text-orange-500`
- L516 tw `border-orange-500`
- L535 tw `text-green-500`
- L535 tw `text-red-500`
- L580 tw `bg-green-50`
- L580 tw `dark:bg-green-950/30`
- L580 tw `bg-red-50`
- L580 tw `dark:bg-red-950/30`
- L585 tw `text-green-700`
- L585 tw `dark:text-green-400`
- L585 tw `text-red-700`
- L585 tw `dark:text-red-400`
- L594 tw `text-green-600`
- L595 tw `text-red-600`
- L624 tw `bg-green-100`
- L624 tw `text-green-800`
- L624 tw `dark:bg-green-900/40`
- L624 tw `dark:text-green-300`
- L625 tw `bg-red-100`
- L625 tw `text-red-800`
- L625 tw `dark:bg-red-900/40`
- L625 tw `dark:text-red-300`
- L633 tw `text-green-500`
- L633 tw `text-red-500`
- L645 tw `bg-green-50`
- L645 tw `text-green-800`
- L645 tw `dark:bg-green-950/40`
- L645 tw `dark:text-green-300`
- L645 tw `bg-red-50`
- L645 tw `text-red-800`
- L645 tw `dark:bg-red-950/40`
- L645 tw `dark:text-red-300`
- L659 tw `bg-black`
- L664 tw `text-white/50`
- L668 tw `bg-black/60`
- L668 tw `text-white`
- L680 tw `bg-amber-50`
- L680 tw `dark:bg-amber-950/20`
- L680 tw `border-amber-200`
- L680 tw `dark:border-amber-800`
- L681 tw `text-amber-700`
- L681 tw `dark:text-amber-400`

### src/components/dashboard/team-optimization/LoadManagement.tsx: 2
- L258 tw `text-white`
- L309 tw `text-white`

### src/components/dashboard/team-optimization/MultiSeasonAnalytics.tsx: 10
- L14 tw `bg-amber-100`
- L14 tw `dark:bg-amber-950/40`
- L14 tw `text-amber-700`
- L14 tw `dark:text-amber-400`
- L14 tw `border-amber-200`
- L14 tw `dark:border-amber-800`
- L152 hex `#1A1A2E`
- L152 hex `#8B8B9E`
- L272 hex `#1A1A2E`
- L272 hex `#1A1A2E`

### src/components/dashboard/team-optimization/OnWaterResults.tsx: 2
- L409 tw `text-green-700`
- L409 tw `dark:text-green-400`

### src/components/dashboard/team-optimization/ParentEmailSection.tsx: 8
- L16 tw `bg-amber-100`
- L16 tw `dark:bg-amber-950/40`
- L16 tw `text-amber-700`
- L16 tw `dark:text-amber-400`
- L16 tw `border-amber-200`
- L16 tw `dark:border-amber-800`
- L247 tw `bg-green-100`
- L247 tw `text-green-700`

### src/components/dashboard/team-optimization/PieceTracker.tsx: 4
- L156 tw `text-green-600`
- L156 tw `text-red-600`
- L160 tw `text-green-600`
- L161 tw `text-red-600`

### src/components/dashboard/team-optimization/PracticeDetail.tsx: 4
- L240 tw `bg-amber-50`
- L240 tw `dark:bg-amber-950/20`
- L240 tw `border-amber-200`
- L240 tw `dark:border-amber-800`

### src/components/dashboard/team-optimization/PracticeVideoUpload.tsx: 6
- L141 tw `bg-black/60`
- L141 tw `hover:bg-black/40`
- L143 tw `text-white`
- L158 tw `bg-black/50`
- L158 tw `text-white`
- L158 tw `hover:bg-red-600/70`

### src/components/dashboard/team-optimization/ProgramDepth.tsx: 6
- L101 tw `text-green-500`
- L105 tw `text-green-500`
- L109 tw `text-green-500`
- L113 tw `text-green-500`
- L139 hex `#f59e0b`
- L147 tw `bg-amber-400`

### src/components/dashboard/team-optimization/RecruitingPortalSettings.tsx: 6
- L11 tw `bg-amber-100`
- L11 tw `dark:bg-amber-950/40`
- L11 tw `text-amber-700`
- L11 tw `dark:text-amber-400`
- L11 tw `border-amber-200`
- L11 tw `dark:border-amber-800`

### src/components/dashboard/team-optimization/TeamBrandingSection.tsx: 14
- L13 tw `bg-amber-100`
- L13 tw `dark:bg-amber-950/40`
- L13 tw `text-amber-700`
- L13 tw `dark:text-amber-400`
- L13 tw `border-amber-200`
- L13 tw `dark:border-amber-800`
- L43 hex `#1A1A2E`
- L105 hex `#1A1A2E`
- L123 tw `bg-white`
- L125 tw `bg-white/20`
- L125 tw `text-white`
- L130 tw `text-white`
- L131 tw `text-white/60`
- L189 hex `#1A1A2E`

### src/components/dashboard/team-optimization/TeamCalendar.tsx: 36
- L320 tw `bg-blue-50/30`
- L320 tw `dark:bg-blue-950/20`
- L320 tw `hover:bg-blue-50/50`
- L320 tw `dark:hover:bg-blue-950/30`
- L325 tw `bg-blue-500`
- L326 tw `bg-green-500`
- L327 tw `bg-blue-400`
- L327 tw `ring-blue-400/50`
- L328 tw `bg-orange-400`
- L334 tw `text-white`
- L358 tw `bg-blue-500`
- L359 tw `bg-green-500`
- L360 tw `bg-blue-400`
- L361 tw `bg-orange-400`
- L394 tw `text-white`
- L423 tw `bg-blue-50`
- L423 tw `dark:bg-blue-950/30`
- L423 tw `border-blue-200`
- L423 tw `dark:border-blue-900`
- L424 tw `text-blue-700`
- L424 tw `dark:text-blue-300`
- L425 tw `text-blue-600/70`
- L425 tw `dark:text-blue-400/70`
- L457 tw `bg-blue-100`
- L457 tw `text-blue-700`
- L457 tw `dark:bg-blue-900/40`
- L457 tw `dark:text-blue-300`
- L484 tw `text-orange-500`
- L519 tw `bg-green-100`
- L519 tw `text-green-800`
- L519 tw `dark:bg-green-900/40`
- L519 tw `dark:text-green-300`
- L519 tw `bg-red-100`
- L519 tw `text-red-800`
- L519 tw `dark:bg-red-900/40`
- L519 tw `dark:text-red-300`

### src/components/dashboard/team-optimization/TeamErgLeaderboard.tsx: 6
- L17 tw `text-yellow-500`
- L17 tw `text-slate-400`
- L17 tw `text-amber-600`
- L103 tw `border-yellow-300`
- L103 tw `ring-yellow-300/50`
- L167 tw `text-green-500`

### src/components/dashboard/team-optimization/TeamEventModal.tsx: 9
- L19 hex `#D4AF37`
- L20 hex `#16a34a`
- L21 hex `#2563eb`
- L22 hex `#ea580c`
- L23 hex `#7c3aed`
- L24 hex `#6b7280`
- L25 hex `#0d9488`
- L26 hex `#1A1A2E`
- L32 hex `#1A1A2E`

### src/components/dashboard/team-optimization/TeamMessageBoard.tsx: 2
- L23 tw `bg-blue-100`
- L23 tw `text-blue-800`

### src/components/dashboard/team-optimization/TeamOptimizationDashboard.tsx: 7
- L279 tw `border-white/10`
- L292 tw `border-white`
- L292 tw `text-white`
- L293 tw `text-white/50`
- L293 tw `hover:text-white/80`
- L299 tw `bg-red-500`
- L299 tw `text-white`

### src/components/dashboard/team-optimization/TeamTrainingPlanSection.tsx: 3
- L322 tw `bg-green-100`
- L322 tw `text-green-800`
- L322 tw `border-green-200`

### src/components/dashboard/team-optimization/TodayTab.tsx: 42
- L26 tw `text-yellow-400`
- L27 tw `text-gray-400`
- L28 tw `text-gray-400`
- L29 tw `text-blue-400`
- L30 tw `text-blue-400`
- L31 tw `text-blue-400`
- L32 tw `text-purple-500`
- L36 tw `bg-green-500`
- L37 tw `bg-red-500`
- L38 tw `bg-yellow-400`
- L331 tw `text-yellow-400`
- L344 tw `text-white`
- L351 tw `bg-white/20`
- L354 tw `text-white/80`
- L359 tw `text-white/70`
- L413 tw `bg-green-500/20`
- L413 tw `text-green-600`
- L413 tw `border-green-500/40`
- L462 tw `text-white`
- L477 tw `bg-blue-500/10`
- L478 tw `text-blue-500`
- L555 tw `bg-red-500/10`
- L555 tw `border-red-500/30`
- L556 tw `text-red-600`
- L560 tw `text-red-600`
- L564 tw `text-red-500/60`
- L631 tw `bg-blue-500/10`
- L631 tw `text-blue-600`
- L748 tw `bg-green-500/20`
- L748 tw `text-green-400`
- L748 tw `border-green-500/30`
- L749 tw `bg-red-500/20`
- L749 tw `text-red-400`
- L749 tw `border-red-500/30`
- L750 tw `bg-gray-500/20`
- L750 tw `text-gray-400`
- L750 tw `border-gray-500/30`
- L751 tw `bg-yellow-500/20`
- L751 tw `text-yellow-400`
- L751 tw `border-yellow-500/30`
- L758 tw `text-blue-400`
- L763 tw `text-yellow-400`

### src/components/dashboard/team-optimization/TrainingPhilosophySection.tsx: 2
- L121 tw `text-green-600`
- L121 tw `dark:text-green-400`

### src/components/dashboard/team-optimization/WellnessCheckin.tsx: 8
- L93 tw `border-green-200`
- L93 tw `dark:border-green-800`
- L93 tw `bg-green-50/30`
- L93 tw `dark:bg-green-950/20`
- L97 tw `text-green-700`
- L97 tw `dark:text-green-400`
- L116 tw `border-amber-200`
- L116 tw `dark:border-amber-800`

### src/components/dashboard/team-optimization/WorkoutComparison.tsx: 32
- L24 hex `#6366f1`
- L24 hex `#f59e0b`
- L24 hex `#10b981`
- L24 hex `#ef4444`
- L24 hex `#8b5cf6`
- L24 hex `#ec4899`
- L72 hex `#94a3b8`
- L424 tw `border-white/5`
- L545 func `rgba(`
- L548 hex `#94a3b8`
- L562 hex `#fff`
- L580 func `rgba(`
- L583 hex `#94a3b8`
- L589 hex `#94a3b8`
- L591 hex `#ffffff`
- L591 hex `#E2E1E9`
- L591 hex `#1A1A2E`
- L592 hex `#94a3b8`
- L593 hex `#fff`
- L614 func `rgba(`
- L615 hex `#94a3b8`
- L650 func `rgba(`
- L651 hex `#94a3b8`
- L694 tw `divide-white/5`
- L734 tw `text-green-400`
- L734 tw `text-red-400`
- L783 tw `text-red-400`
- L797 tw `text-green-400`
- L798 tw `text-blue-400`
- L800 tw `text-yellow-400`
- L801 tw `text-cyan-400`
- L802 tw `text-orange-400`

### src/components/dashboard/team-optimization/WorkoutHistory.tsx: 18
- L121 tw `text-green-600`
- L121 tw `text-red-500`
- L172 tw `bg-green-100`
- L172 tw `dark:bg-green-900/30`
- L172 tw `bg-red-100`
- L172 tw `dark:bg-red-900/30`
- L177 tw `text-green-700`
- L177 tw `dark:text-green-400`
- L177 tw `text-red-600`
- L177 tw `dark:text-red-400`
- L190 tw `bg-green-50`
- L190 tw `dark:bg-green-900/20`
- L190 tw `text-green-800`
- L190 tw `dark:text-green-300`
- L190 tw `bg-red-50`
- L190 tw `dark:bg-red-900/20`
- L190 tw `text-red-800`
- L190 tw `dark:text-red-300`

### src/components/dashboard/team-optimization/constants.ts: 13
- L56 tw `bg-green-500`
- L56 tw `bg-green-400`
- L56 tw `bg-green-300`
- L57 tw `bg-yellow-300`
- L57 tw `bg-yellow-400`
- L57 tw `bg-yellow-500`
- L58 tw `bg-orange-400`
- L58 tw `bg-red-400`
- L58 tw `bg-red-500`
- L58 tw `bg-red-600`
- L63 tw `bg-green-500/70`
- L64 tw `bg-yellow-400/70`
- L65 tw `bg-red-500/70`

### src/components/tour/TourOverlay.tsx: 22
- L35 hex `#0ea5e9`
- L35 hex `#6366f1`
- L35 hex `#22c55e`
- L36 hex `#f59e0b`
- L36 hex `#ec4899`
- L36 hex `#0ea5e9`
- L44 tw `bg-black/60`
- L45 tw `bg-white`
- L45 tw `dark:bg-gray-900`
- L110 func `rgba(`
- L111 func `rgba(`
- L131 hex `#0ea5e9`
- L131 func `rgba(`
- L144 hex `#0ea5e9`
- L146 tw `bg-white`
- L146 tw `dark:bg-gray-900`
- L162 tw `bg-gray-100`
- L162 tw `dark:bg-gray-800`
- L164 hex `#0ea5e9`
- L189 hex `#0ea5e9`
- L189 hex `#0284c7`
- L189 tw `text-white`

### src/components/tour/WelcomeModal.tsx: 7
- L9 tw `bg-black/60`
- L10 tw `bg-white`
- L10 tw `dark:bg-gray-900`
- L11 hex `#0ea5e9`
- L20 hex `#0ea5e9`
- L20 hex `#0284c7`
- L20 tw `text-white`

### src/components/ui/alert-dialog.tsx: 1
- L19 tw `bg-black/80`

### src/components/ui/alert.tsx: 1
- L12 dark `dark:border-destructive`

### src/components/ui/chart.tsx: 5
- L48 hex `#ccc`
- L48 hex `#fff`
- L48 hex `#ccc`
- L48 hex `#ccc`
- L48 hex `#fff`

### src/components/ui/dialog.tsx: 1
- L22 tw `bg-black/80`

### src/components/ui/drawer.tsx: 1
- L21 tw `bg-black/80`

### src/components/ui/sheet.tsx: 1
- L22 tw `bg-black/80`

### src/components/ui/toast.tsx: 4
- L70 tw `text-red-300`
- L70 tw `hover:text-red-50`
- L70 tw `focus:ring-red-400`
- L70 tw `focus:ring-offset-red-600`

### src/context/TeamBrandingContext.tsx: 1
- L6 hex `#1A1A2E`

### src/index.css: 20
- L21 hex `#1A1A2E`
- L59 hex `#2272FF`
- L116 hex `#08121F`
- L116 hex `#08121F`
- L117 hex `#08121F`
- L117 hex `#08121F`
- L118 hex `#132036`
- L118 hex `#132036`
- L119 hex `#08121F`
- L119 hex `#0D1929`
- L120 hex `#08121F`
- L120 hex `#08121F`
- L121 hex `#08121F`
- L121 hex `#08121F`
- L126 func `rgba(`
- L127 func `rgba(`
- L128 func `rgba(`
- L129 func `rgba(`
- L132 func `rgba(`
- L339 func `rgba(`

### src/lib/design-system.ts (token file, allowed): 15
- L15 hex `#08121F`
- L16 hex `#0D1929`
- L17 hex `#132036`
- L18 hex `#1A2C47`
- L19 func `rgba(`
- L20 func `rgba(`
- L21 hex `#FFFFFF`
- L22 hex `#8A9FBB`
- L23 hex `#8095B2`
- L24 hex `#2272FF`
- L25 hex `#3A80FF`
- L26 hex `#22C55E`
- L27 hex `#F59E0B`
- L28 hex `#EF4444`
- L29 func `rgba(`

### src/lib/forceCurveDraw.ts: 4
- L25 hex `#E2E1E9`
- L39 hex `#6B6B7D`
- L55 hex `#6B6B7D`
- L62 hex `#6B6B7D`

### src/pages/AthleteProfile.tsx: 26
- L264 tw `from-slate-50`
- L264 tw `to-blue-50`
- L264 tw `dark:from-slate-950`
- L264 tw `dark:to-slate-900`
- L289 tw `border-white`
- L289 tw `dark:border-slate-900`
- L302 tw `text-white`
- L311 tw `text-white`
- L364 tw `text-yellow-500`
- L502 tw `bg-blue-500/10`
- L502 tw `border-blue-500/20`
- L503 tw `text-blue-600`
- L503 tw `dark:text-blue-400`
- L569 tw `border-green-200`
- L569 tw `dark:border-green-800`
- L571 tw `text-green-700`
- L571 tw `dark:text-green-400`
- L586 tw `bg-blue-500/10`
- L586 tw `border-blue-500/20`
- L587 tw `text-blue-600`
- L587 tw `dark:text-blue-400`
- L745 tw `text-green-700`
- L745 tw `bg-green-100`
- L745 tw `dark:bg-green-900/30`
- L745 tw `dark:text-green-400`
- L746 tw `bg-green-500`

### src/pages/Auth.tsx: 42
- L170 tw `text-white`
- L174 tw `border-white/30`
- L177 tw `text-white/90`
- L180 tw `text-white/80`
- L194 hex `#f8f9fb`
- L243 tw `bg-white`
- L243 tw `border-gray-300`
- L243 tw `text-gray-700`
- L243 tw `hover:bg-gray-50`
- L243 tw `active:bg-gray-100`
- L246 hex `#4285F4`
- L247 hex `#34A853`
- L248 hex `#FBBC05`
- L249 hex `#EA4335`
- L255 tw `border-gray-200`
- L258 tw `bg-white`
- L258 tw `text-gray-400`
- L317 tw `border-blue-500`
- L317 tw `bg-blue-50`
- L317 tw `dark:bg-blue-950/30`
- L318 tw `border-gray-200`
- L318 tw `hover:border-gray-300`
- L321 tw `text-blue-700`
- L321 tw `dark:text-blue-400`
- L329 tw `bg-white`
- L329 tw `border-gray-300`
- L329 tw `text-gray-700`
- L329 tw `hover:bg-gray-50`
- L329 tw `active:bg-gray-100`
- L332 hex `#4285F4`
- L333 hex `#34A853`
- L334 hex `#FBBC05`
- L335 hex `#EA4335`
- L341 tw `border-gray-200`
- L344 tw `bg-white`
- L344 tw `text-gray-400`
- L397 tw `bg-red-500`
- L397 tw `bg-red-500`
- L397 tw `bg-yellow-500`
- L397 tw `bg-yellow-500`
- L397 tw `bg-blue-500`
- L397 tw `bg-green-500`

### src/pages/Coaches.tsx: 89
- L65 hex `#FFFFFF`
- L68 func `rgba(`
- L69 hex `#1A1A2E`
- L70 hex `#FFFFFF`
- L70 hex `#E2E1E9`
- L71 func `hsla(`
- L72 hex `#FFFFFF`
- L72 hex `#E2E1E9`
- L73 func `hsla(`
- L75 hex `#1A1A2E`
- L75 hex `#FFFFFF`
- L75 hex `#1A1A2E`
- L76 func `rgba(`
- L77 hex `#1A1A2E`
- L77 func `rgba(`
- L78 hex `#1A1A2E`
- L80 hex `#FFFFFF`
- L80 hex `#1A1A2E`
- L80 hex `#FFFFFF`
- L82 hex `#FFFFFF`
- L82 func `rgba(`
- L83 hex `#FFFFFF`
- L102 hex `#FFFFFF`
- L104 func `rgba(`
- L111 hex `#1A1A2E`
- L128 hex `#FFFFFF`
- L132 hex `#1A1A2E`
- L132 func `rgba(`
- L132 func `rgba(`
- L135 hex `#1A1A2E`
- L138 func `rgba(`
- L159 func `rgba(`
- L166 hex `#F7F7FA`
- L168 hex `#1A1A2E`
- L171 func `rgba(`
- L176 hex `#ffffff`
- L176 hex `#E2E1E9`
- L177 hex `#e24b4a`
- L177 func `rgba(`
- L179 hex `#1A1A2E`
- L180 func `rgba(`
- L188 hex `#ffffff`
- L190 hex `#1A1A2E`
- L193 func `rgba(`
- L200 hex `#1A1A2E`
- L201 func `rgba(`
- L209 hex `#1A1A2E`
- L214 hex `#ffffff`
- L215 func `rgba(`
- L221 func `rgba(`
- L221 func `rgba(`
- L222 func `rgba(`
- L226 func `rgba(`
- L227 hex `#FFFFFF`
- L230 hex `#ffffff`
- L231 func `rgba(`
- L239 hex `#F7F7FA`
- L241 hex `#1A1A2E`
- L244 func `rgba(`
- L251 hex `#1A1A2E`
- L251 hex `#ffffff`
- L254 hex `#1A1A2E`
- L255 func `rgba(`
- L256 hex `#1A1A2E`
- L257 func `rgba(`
- L261 hex `#1A1A2E`
- L262 hex `#1A1A2E`
- L273 hex `#1A1A2E`
- L274 hex `#1A1A2E`
- L274 hex `#ffffff`
- L277 hex `#1A1A2E`
- L278 func `rgba(`
- L279 hex `#1A1A2E`
- L280 func `rgba(`
- L284 hex `#1A1A2E`
- L285 hex `#1A1A2E`
- L300 hex `#1A1A2E`
- L309 hex `#1A1A2E`
- L311 hex `#ffffff`
- L314 func `rgba(`
- L335 hex `#1A1A2E`
- L335 func `rgba(`
- L341 hex `#ffffff`
- L343 func `rgba(`
- L356 func `rgba(`
- L357 hex `#ffffff`
- L358 func `rgba(`
- L365 func `rgba(`
- L366 func `rgba(`

### src/pages/Concept2Callback.tsx: 5
- L119 tw `bg-white`
- L131 tw `bg-green-100`
- L132 tw `text-green-600`
- L146 tw `bg-red-100`
- L147 tw `text-red-600`

### src/pages/Dashboard.tsx: 7
- L552 tw `border-white/10`
- L560 tw `border-white/20`
- L560 tw `bg-white/10`
- L563 tw `text-white`
- L573 tw `text-white/80`
- L573 tw `hover:text-white`
- L573 tw `hover:bg-white/10`

### src/pages/Index.tsx: 47
- L27 func `hsl(`
- L28 func `hsl(`
- L34 func `hsl(`
- L35 func `hsl(`
- L41 func `hsl(`
- L42 func `hsl(`
- L48 func `hsl(`
- L49 func `hsl(`
- L55 func `hsl(`
- L56 func `hsl(`
- L62 func `hsl(`
- L63 func `hsl(`
- L80 func `hsl(`
- L81 func `hsl(`
- L82 func `hsl(`
- L91 tw `border-white/30`
- L97 tw `bg-white/15`
- L97 tw `text-white`
- L97 tw `border-white/20`
- L98 func `hsl(`
- L104 tw `text-white`
- L106 func `hsl(`
- L106 tw `to-white`
- L110 tw `text-white/90`
- L120 tw `bg-white/10`
- L120 tw `text-white`
- L120 tw `border-white/10`
- L120 tw `hover:bg-white/20`
- L122 func `hsl(`
- L135 func `hsl(`
- L135 tw `bg-white`
- L135 tw `hover:bg-white/90`
- L144 tw `border-white/40`
- L144 tw `text-white`
- L144 tw `hover:bg-white/15`
- L144 tw `hover:border-white/60`
- L153 func `hsl(`
- L153 tw `bg-white`
- L153 tw `hover:bg-white/90`
- L234 tw `bg-white/10`
- L235 func `hsl(`
- L239 func `hsl(`
- L241 tw `text-white`
- L244 tw `text-white/90`
- L251 func `hsl(`
- L251 tw `bg-white`
- L251 tw `hover:bg-white/90`

### src/pages/LeaderboardPage.tsx: 10
- L112 tw `text-emerald-600`
- L124 tw `text-yellow-500`
- L125 tw `text-gray-400`
- L126 tw `text-amber-600`
- L641 tw `bg-emerald-50`
- L641 tw `border-emerald-200`
- L641 tw `dark:bg-emerald-950/30`
- L641 tw `dark:border-emerald-900`
- L641 tw `text-emerald-800`
- L641 tw `dark:text-emerald-300`

### src/pages/NotFound.tsx: 4
- L12 tw `bg-gray-100`
- L15 tw `text-gray-600`
- L16 tw `text-blue-500`
- L16 tw `hover:text-blue-700`

### src/pages/PersonalRecordsPage.tsx: 13
- L124 tw `border-white/20`
- L135 hex `#f59e0b`
- L193 hex `#f59e0b`
- L204 tw `text-green-400`
- L222 hex `#1A1A2E`
- L256 func `rgba(`
- L260 func `rgba(`
- L267 hex `#FFFFFF`
- L267 hex `#E2E1E9`
- L267 hex `#1A1A2E`
- L273 hex `#1A1A2E`
- L275 hex `#1A1A2E`
- L276 hex `#f59e0b`

### src/pages/PricingPage.tsx: 88
- L317 tw `text-green-500`
- L330 tw `text-white`
- L353 tw `text-green-600`
- L362 tw `bg-green-50`
- L362 tw `dark:bg-green-950/30`
- L362 tw `border-green-200`
- L362 tw `dark:border-green-800`
- L363 tw `text-green-600`
- L381 tw `text-green-500`
- L409 tw `text-white`
- L425 tw `text-green-600`
- L436 tw `bg-green-50`
- L436 tw `dark:bg-green-950/30`
- L436 tw `border-green-200`
- L436 tw `dark:border-green-800`
- L437 tw `text-green-600`
- L445 tw `text-green-500`
- L459 tw `text-white`
- L475 tw `text-green-600`
- L481 tw `bg-green-50`
- L481 tw `dark:bg-green-950/30`
- L481 tw `border-green-200`
- L481 tw `dark:border-green-800`
- L482 tw `text-green-600`
- L490 tw `text-green-500`
- L560 tw `bg-green-100`
- L560 tw `dark:bg-green-950/40`
- L560 tw `text-green-700`
- L560 tw `dark:text-green-400`
- L560 tw `border-green-200`
- L560 tw `dark:border-green-800`
- L561 tw `bg-green-500`
- L571 tw `bg-blue-50`
- L571 tw `dark:bg-blue-950/30`
- L571 tw `border-blue-200`
- L571 tw `dark:border-blue-800`
- L572 tw `text-blue-600`
- L572 tw `dark:text-blue-400`
- L573 tw `text-blue-700`
- L573 tw `dark:text-blue-300`
- L574 tw `text-blue-600`
- L574 tw `dark:text-blue-400`
- L593 tw `bg-amber-600`
- L593 tw `text-white`
- L608 tw `bg-amber-50`
- L608 tw `dark:bg-amber-950/20`
- L608 tw `border-amber-200`
- L608 tw `dark:border-amber-800`
- L608 tw `text-amber-800`
- L608 tw `dark:text-amber-300`
- L615 tw `bg-blue-50`
- L615 tw `dark:bg-blue-950/20`
- L615 tw `border-blue-200`
- L615 tw `dark:border-blue-800`
- L615 tw `text-blue-800`
- L615 tw `dark:text-blue-300`
- L630 tw `bg-blue-500`
- L640 tw `bg-purple-500`
- L649 tw `bg-slate-50`
- L649 tw `dark:bg-slate-900/40`
- L649 tw `border-slate-200`
- L649 tw `dark:border-slate-700`
- L650 tw `text-slate-700`
- L650 tw `dark:text-slate-300`
- L651 tw `text-slate-900`
- L651 tw `dark:text-white`
- L652 tw `text-slate-900`
- L652 tw `dark:text-white`
- L670 tw `bg-green-50`
- L670 tw `dark:bg-green-950/20`
- L670 tw `border-green-200`
- L670 tw `dark:border-green-800`
- L671 tw `text-green-800`
- L671 tw `dark:text-green-300`
- L681 tw `text-blue-500`
- L682 tw `text-green-500`
- L683 tw `text-purple-500`
- L705 tw `border-white/20`
- L738 tw `text-white/70`
- L739 tw `text-white`
- L741 tw `text-white/75`
- L752 tw `text-white/50`
- L783 tw `text-white`
- L784 tw `text-white/70`
- L796 tw `border-white/30`
- L796 tw `text-white`
- L796 tw `hover:bg-white/10`
- L801 tw `text-white/40`

### src/pages/RecruitingPortalPage.tsx: 8
- L71 hex `#1A1A2E`
- L96 tw `text-white`
- L99 tw `bg-white`
- L104 tw `text-white/60`
- L106 tw `text-white/70`
- L111 tw `border-white/40`
- L111 tw `text-white`
- L111 tw `hover:bg-white/10`

### src/pages/TeamPortalPage.tsx: 9
- L62 hex `#1A1A2E`
- L87 tw `text-white`
- L90 tw `bg-white`
- L96 tw `text-white/70`
- L97 tw `text-white/60`
- L151 tw `text-white`
- L153 tw `text-white/70`
- L156 tw `bg-white`
- L156 tw `hover:bg-white/90`

### src/pages/WhoopCallback.tsx: 5
- L115 tw `bg-white`
- L125 tw `bg-green-100`
- L126 tw `text-green-600`
- L137 tw `bg-red-100`
- L138 tw `text-red-600`

### src/styles/design-tokens.css (token file, allowed): 17
- L27 func `rgb(`
- L30 func `rgba(`
- L31 hex `#08121F`
- L32 hex `#0D1929`
- L33 hex `#132036`
- L34 hex `#1A2C47`
- L35 func `rgba(`
- L36 func `rgba(`
- L39 hex `#FFFFFF`
- L40 hex `#8A9FBB`
- L41 hex `#8095B2`
- L46 hex `#2272FF`
- L47 hex `#3A80FF`
- L48 hex `#22C55E`
- L49 hex `#F59E0B`
- L50 hex `#EF4444`
- L51 func `rgba(`


## After

Zero hard-coded colors remain in Job 2's files outside the token files, except these, each kept on purpose:

| File | Hits | Reason |
|---|---|---|
| `index.html` | 2 | `<meta name="theme-color">` and `<body>` pre-paint background: canvas `#08121F`. Static HTML cannot read CSS variables before the bundle loads. |
| `public/manifest.json`, `public/site.webmanifest` | 2 + 2 | `theme_color` / `background_color` = canvas `#08121F` (JSON cannot reference tokens). |
| `public/coach-quickstart.html` | 13 | Standalone printable page served as-is. All colors go through one `:root` block that mirrors the design tokens exactly; the rules use `var(--...)`. |
| `public/placeholder.svg` | 6 | Unused shadcn placeholder asset; recolored to token values (surface-1/2/3, text-secondary/tertiary). SVG served as an image cannot read CSS variables. |
| `src/pages/Auth.tsx` | 8 | Google "G" logo (`#4285F4 #34A853 #FBBC05 #EA4335`), twice. Third-party brand mark, must not be recolored. |
| `src/components/dashboard/HealthKitConnect.tsx` | 2 | Apple Health brand icon (red tile, white heart). Third-party brand mark. |
| `src/components/ui/chart.tsx` | 5 | Not colors in use: attribute selectors (`[stroke='#ccc']`, `[stroke='#fff']`) that match recharts' default strokes so shadcn can override them with tokens. |
| Data-driven | - | `teams.primary_color` (stripes above), forum category `color` from the database (dot/badge in `DashboardCommunityFeed.tsx`, `ForumCategoryList.tsx`; fallback now `colors.accent`). Not literals, so not counted. |

Raw scanner output for the after state (token files and Job 3 files included for completeness):


### index.html: 2
- L11 hex `#08121F`
- L57 hex `#08121F`

### public/coach-quickstart.html: 13
- L11 hex `#08121F`
- L11 hex `#0D1929`
- L11 hex `#132036`
- L11 hex `#1A2C47`
- L12 func `rgba(`
- L12 func `rgba(`
- L13 hex `#FFFFFF`
- L13 hex `#8A9FBB`
- L13 hex `#8095B2`
- L14 hex `#2272FF`
- L14 hex `#3A80FF`
- L15 func `rgba(`
- L15 func `rgba(`

### public/manifest.json: 2
- L7 hex `#08121F`
- L8 hex `#08121F`

### public/placeholder.svg: 6
- L1 hex `#132036`
- L1 hex `#1A2C47`
- L1 hex `#8095B2`
- L1 hex `#0D1929`
- L1 hex `#8A9FBB`
- L1 hex `#8095B2`

### public/site.webmanifest: 2
- L9 hex `#08121F`
- L10 hex `#08121F`

### src/components/dashboard/HealthKitConnect.tsx: 2
- L6 hex `#FF3B30`
- L9 named `fill="white"`

### src/components/ui/chart.tsx: 5
- L48 hex `#ccc`
- L48 hex `#fff`
- L48 hex `#ccc`
- L48 hex `#ccc`
- L48 hex `#fff`

### src/lib/design-system.ts (token file, allowed): 16
- L15 hex `#08121F`
- L16 hex `#0D1929`
- L17 hex `#132036`
- L18 hex `#1A2C47`
- L19 func `rgba(`
- L20 func `rgba(`
- L21 hex `#FFFFFF`
- L22 hex `#8A9FBB`
- L23 hex `#8095B2`
- L24 hex `#2272FF`
- L25 hex `#3A80FF`
- L26 hex `#22C55E`
- L27 hex `#F59E0B`
- L28 hex `#EF4444`
- L29 func `rgba(`
- L38 func `rgba(`

### src/pages/Auth.tsx: 8
- L246 hex `#4285F4`
- L247 hex `#34A853`
- L248 hex `#FBBC05`
- L249 hex `#EA4335`
- L332 hex `#4285F4`
- L333 hex `#34A853`
- L334 hex `#FBBC05`
- L335 hex `#EA4335`

### src/styles/design-tokens.css (token file, allowed): 17
- L27 func `rgb(`
- L30 func `rgba(`
- L31 hex `#08121F`
- L32 hex `#0D1929`
- L33 hex `#132036`
- L34 hex `#1A2C47`
- L35 func `rgba(`
- L36 func `rgba(`
- L39 hex `#FFFFFF`
- L40 hex `#8A9FBB`
- L41 hex `#8095B2`
- L46 hex `#2272FF`
- L47 hex `#3A80FF`
- L48 hex `#22C55E`
- L49 hex `#F59E0B`
- L50 hex `#EF4444`
- L51 func `rgba(`

