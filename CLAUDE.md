# CrewSync

CrewSync is a **team-first** platform for rowing programs (high school, club, college). Coaches run practice; athletes join a team with a join code. There is **no solo or individual use**: an athlete without a team only sees the join-code screen.

## Stack

- React + TypeScript + Vite, Tailwind, shadcn/ui (`src/components/ui`, `components.json`).
- Supabase: Postgres + RLS, realtime, storage, and edge functions in `supabase/functions/`. Client in `src/integrations/supabase/client.ts`, generated types in `src/integrations/supabase/types.ts`.
- Capacitor iOS wrapper (`capacitor.config.ts`, `ios/`).
- `mobile/` is a separate Expo app. It is **out of scope** unless a task names it.

## App shells

- **Coach:** `src/pages/CoachPage.tsx` (auth + role guard) renders `src/components/coach/CoachApp.tsx` with three tabs: Today / Team / Settings. Coach Today is `src/components/dashboard/team-optimization/CoachTodayView.tsx`; Team tools come from `TeamOptimizationDashboard` in the same folder.
- **Athlete:** `src/pages/Dashboard.tsx` with tabs Today / Plan / Team / Settings in `src/components/dashboard/tabs/` (`AthleteTodayTab`, `PlanTab`, `TeamHubTab`, `SettingsTab`; shared pieces in `teamSections.tsx`). Coaches are redirected to the coach shell.
- **Join-code gate:** in `Dashboard.tsx`, an athlete with no `team_members` row gets `JoinTeamState` (from `teamSections.tsx`), which calls RPC `join_team_by_code`. Coxswains use the same shell.
- **Organizers** (`profiles.user_type = "organizer"`) bypass the gate and get the athletic director dashboard (`src/components/dashboard/AthleticDirectorDashboard.tsx`).
- Team name / color / id for the athlete shell come from `src/context/TeamBrandingContext.tsx`.

## Key flows and tables

- **Attendance:** `attendance` table, live check-ins via Supabase realtime. (`practice_attendance` is a legacy separate table.)
- **Workouts:** coach drafts in `practice_entry_drafts` (hidden from athletes), publishing writes `practice_entries`.
- **Lineups:** `boat_lineups`, published via RPC `publish_lineup`. Seat order is displayed C, 8 .. 1.
- **Erg pieces:** `erg_assignments` and `erg_assignment_results` (manual result entry is the supported path).
- **Communication:** team board `team_board_posts` (coach-moderated, `TeamMessageBoard.tsx`); coach/athlete DMs `coach_athlete_messages` (SafeSport). Old `team_messages` rows are no longer shown.
- **Plans:** `team_plans` (coach plan for the team) and `workout_plans` (per-athlete rows, including personalized copies of the team plan). Plan date helpers in `src/lib/planDates.ts`.

## Training plan generation (edge functions)

- `generate-team-plan`: coach AI plan for the whole team, then personalized per athlete by best 2K and written to each athlete's `workout_plans`. UI: `src/components/coach/GenerateTeamPlan.tsx`.
- `import-team-plan`: coach imports an existing plan from a spreadsheet (AI parse into `team_plans` + per-athlete `workout_plans`). UI: `src/components/coach/ImportTeamPlan.tsx`.
- `generate-workout`: athlete personal plan (called through `src/lib/api.ts`).
- **Philosophy fallback:** if a team has no uploaded philosophy (`team_training_philosophy`), the functions fall back to defaults (`DEFAULT_SYSTEM_PROMPT` in generate-team-plan; `default_training_philosophy` then `FALLBACK_PHILOSOPHY` in generate-workout). Never block generation on a missing philosophy.

## Design system

- Dark-only tokens in `src/styles/design-tokens.css` (canvas `#08121F`, surface-1/2/3, accent `#2272FF`), aliased to shadcn variables in `src/index.css`.
- Font: Space Grotesk. Section labels use `.label-caption`; numbers use `.data-value`.
- Layout: flat rows with dividers (`divide-y divide-border`, `border-b border-border`), grouped list rows with a chevron. **No card soup.** Lucide icons at `strokeWidth={1.5}`, 44px touch targets.
- Design for a 390px-wide phone first.
- Marketing pages (`LandingPage.tsx`, `Coaches.tsx`, `PricingPage.tsx`) have their own styling.

## Conventions

- Features removed in the team-focus rework stay out of the UI and out of marketing copy: nutrition, individual recovery/sleep dashboards, 2K predictor, global leaderboard, individual H2H matchmaking, calculators, technique/video critique, personal AI chat, Whoop, solo live erg/force curves, workout comparison, load management, streaks/achievements/challenges/friends. Do not reintroduce them.
- Removed routes redirect through `src/components/routing/TodayRedirect.tsx` (wired in `src/App.tsx`).
- **Do not drop tables** or write destructive migrations for removed features; just stop using them.
- Do not touch Stripe checkout logic or prices without an explicit request.
- `REWORK_PLAN.md` documents the rework inventory and decisions.

## Commands

- `npm run dev` (Vite on port 8080)
- `npm run build`
- `npx tsc --noEmit -p tsconfig.app.json` has a **pre-existing baseline of about 162 errors**. Judge type changes against that baseline, not zero.
