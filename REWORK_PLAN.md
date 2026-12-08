# CrewSync Team-Focus Rework — Phase 1 Inventory

Branch: `team-focus-rework`. Phase 1 is inventory only. No existing file was changed.

Scope rule for later phases: features are cut from **UI, routes and nav only**. No DB, edge function, Stripe, auth or `ios/` changes. Cut routes redirect to "Today".

"Today" means `/dashboard`, the athlete shell (Team tab), for athletes and coxswains, and `/teams/today` (CoachApp Today) for coaches. `App.tsx:197-209` (`getDestinationForUser`) already picks between these by role, so a small `<RoleTodayRedirect />` can reuse that logic.

How this was read: the shells, nav, tabs, plan components and the relevant edge-function sections were read in full, at the file:line ranges cited. Every other component was classified from a full reverse-import graph of `src/` (a Python script in the scratchpad that parses every `import`/`from`), with targeted greps and partial reads. Components marked "UNREACHABLE" have **no import path from `src/main.tsx`**. They are dead code today, and removing them from nav changes nothing.

---

## 1. Summary

**Shells**
- **Coach:** `/teams/today` and `/coach/today` render `CoachPage` → `CoachApp` (`src/components/coach/CoachApp.tsx`). It has 3 bottom tabs: Today, More and Settings.
  - Today renders `CoachTodayView`.
  - More renders `CoachMoreGrid`. Each row opens `TeamOptimizationDashboard` (TOD) at `initialSection`, or one of the 4 plan screens.
  - Settings renders `CoachSettings`.
- **Athlete/cox:** `/dashboard` renders `Dashboard.tsx`, a 6-button bottom bar: Team, Me, Performance, Compete, More and Settings.
- **Unused athlete views:** `AthleteTeamsView`, `TodayTab` and `AthleteTeamTab` are the athlete views inside TOD. They are effectively unreachable, because only `CoachApp` mounts TOD and it always passes `isCoach={true}`.

**Biggest dependency findings**
1. **Team H2H (`RaceSection.tsx`) is self-contained.** It needs only `BleContext` (`src/context/BleContext.tsx`), `src/lib/ble.ts`, `src/lib/ergFormat.ts`, recharts and the `race_rooms`, `race_participants` and `race_queue` tables. It does **not** use LiveErgView, RacePaceBoat, ForceCurveCanvas/ForceCurvePostWorkout, ErgWorkoutSection or `usePM5Bluetooth`.
   - "Individual H2H" is the matchmaking path: "Find a Race" card at `RaceSection.tsx:1159-1195`, plus `joinMatchmaking`/`leaveMatchmaking` at `:380-484`. Remove that card.
   - Keep Create/Join room, at `:302-377` and the cards at `:1063-1157`, as team H2H.
2. **Team erg assignments only reach LiveErgView through a CustomEvent.**
   - `AthleteErgAssignment.tsx:192-196` "Log with PM5" dispatches `navigate_to_live_erg`.
   - `Dashboard.tsx:190-202` stashes the assignment in `sessionStorage` and switches to the Performance tab.
   - `PerformanceTab.tsx:234-238` then opens `<LiveErgView />`.
   - **`LiveErgView` never reads `pending_erg_assignment`** (grep: only `Dashboard.tsx` writes it). The PM5 path therefore records a generic `erg_workouts` row and does not link it to the assignment. The manual-log path (`AthleteErgAssignment` → `erg_assignment_results` upsert) is the one that works.
   - If "PM5 for team assignments" must survive, keep `LiveErgView` + `PostWorkoutScreen` + `WorkoutBuilderModal` + `lib/ble.ts` + `lib/forceCurve.ts` + `lib/ergFormat.ts` + `lib/pm5Control.ts` + `BleContext`. Reach it only from the assignment, not from a solo Performance entry.
   - Otherwise hide the "Log with PM5" button (`AthleteErgAssignment.tsx:~484`) and cut LiveErgView entirely.
3. **Athlete-side KEEP features are unreachable today.** The current athlete shell (`Dashboard.tsx` tabs) never mounts these:
   - erg assignments (`ErgAssignments` with `isCoach=false` / `AthleteErgAssignment`)
   - wellness check-in (`WellnessCheckin.tsx`, imported nowhere)
   - team calendar (`TeamCalendar`)
   - team leaderboard (`TeamErgLeaderboard`)
   - the moderated team message board (`TeamMessageBoard`)
   - SafeSport DMs (`DirectMessages`)

   They exist only inside the unused `AthleteTeamsView`. Phase 2 must wire them into the athlete shell.
4. **The athlete and coach message boards use different tables.**
   - Athlete `TeamTab` Messages uses `MessageBoard.tsx` on the **`team_messages`** table (`TeamTab.tsx:690-748`).
   - Coach Today/More uses `TeamMessageBoard.tsx` on **`team_board_posts`**. That table has pin and delete moderation (`TeamMessageBoard.tsx:154-170`).
   - Coaches and athletes are not reading the same board. Switch the athlete side to `TeamMessageBoard`.
5. **The Athletic Director dashboard and Organization plan UI are unreachable.**
   - `AthleticDirectorDashboard.tsx` and `OrganizationSection.tsx` have no importer.
   - CoachMoreGrid row "Athletic Director" (`key: "organization"`, `CoachMoreGrid.tsx:66`) has no case in TOD's switch (`TeamOptimizationDashboard.tsx:134-174`). It falls to `default`, which renders **TeamOverview**. That is a live bug.

**Philosophy fallback**
- Every plan generator already falls back when no philosophy is uploaded:
  - `generate-team-plan` uses its hardcoded `DEFAULT_SYSTEM_PROMPT`.
  - `generate-team-training-plan` and `generate-workout` use the `default_training_philosophy` table, then the hardcoded `FALLBACK_PHILOSOPHY`.
- No edge-function change is needed. The **UI** is the blocker: `GenerateTeamPlan` "My Style" mode disables the Generate button when no philosophy exists (`GenerateTeamPlan.tsx:49,122-129,212`). Remove the My Style entry, or fold it into a single "Generate Team Plan" entry (details in section 6).

**Team gate**
- Membership comes from `team_members` (`Dashboard.tsx:350-359`, query key `user-team-memberships`; `hasTeam` at `:363-364`).
- A full-screen join-code card already exists at `Dashboard.tsx:500-550`. It has an "Explore the App" escape (`:535-544`), and the `:385-386` branch drops team-less users into Performance. Those two are what must change.

---

## 2. Routes table (`src/App.tsx:253-282`; no nested routers)

| Path | Component | Status | Redirect target / note |
|---|---|---|---|
| `/` | `LandingPage` (web) / Navigate `/auth` (native) | KEEP | Marketing; copy update needed (section 10) |
| `/dashboard` | `Dashboard` (athlete shell) | KEEP | Becomes athlete "Today". Add team gate |
| `/teams/today` | `CoachPage` → `CoachApp` | KEEP | Coach Today |
| `/coach/today` | `CoachPage` | KEEP | Alias |
| `/coach` | Navigate `/coach/today` | KEEP | |
| `/auth` | `Auth` | KEEP | No auth changes |
| `/auth/signup` | `Auth defaultTab="signup"` | KEEP | |
| `/athlete/:username` | `AthleteProfile` | QUESTION → KEEP (recruiting) | Linked from recruiting portal (`RecruitingPortalPage.tsx:145`) and leaderboards. Its Whoop connect section (`AthleteProfile.tsx:21,203,280,332`) and follow buttons are individual features: strip them in Phase 2 |
| `/athlete/:username/prs` | `PersonalRecordsPage` | QUESTION → CUT | Personal PR showcase. Redirect to Today. Only linked from `AthleteProfile.tsx:694` |
| `/directory` | `DirectoryPage` | QUESTION | Public program/athlete directory. Recommend KEEP as a recruiting surface, or CUT. In `PUBLIC_PREFIXES` (`App.tsx:182`) |
| `/auth/concept2/callback` | `Concept2Callback` | KEEP | C2 sync for team results |
| `/auth/whoop/callback` | `WhoopCallback` | CUT | Redirect to Today. The native deep-link handler `App.tsx:126-145` can stay (no auth change); it only fires if Whoop OAuth is started, and nothing will start it |
| `/regatta/:id` | `RegattaPage` | KEEP | Regattas |
| `/privacy`, `/terms` | `PrivacyPolicy`, `TermsOfService` | KEEP | |
| `/leaderboard` | `LeaderboardPage` | CUT | Global leaderboard. Redirect to Today. Remove `/leaderboard` from `PUBLIC_PREFIXES` (`App.tsx:182`) so a signed-in user is not held there. It has a "Teams" tab (`LeaderboardPage.tsx:381+`) that is cross-program, not team-internal |
| `/pricing` | `PricingPage` | KEEP | Copy update needed |
| `/coaches` | `Coaches` | KEEP | Marketing |
| `/team/:slug` | `TeamPortalPage` | KEEP | Team branding/portal |
| `/admin` | `AdminPage` | KEEP (internal) | Owner-only AI cost monitor |
| `/recruit/:slug` | `RecruitingPortalPage` | KEEP | Recruiting hub public portal |
| `*` | `NotFound` | KEEP | |
| (none) | `src/pages/Index.tsx` | UNREACHABLE | Old landing page, never imported. Ignore |

Also: `vercel.json` rewrites everything to `index.html`, so no server-side route changes are needed.

---

## 3. Nav items table

### 3a. Athlete bottom bar — `src/pages/Dashboard.tsx:471-478`, rendered `:709-740`
| Tab id | Label | Component | Status |
|---|---|---|---|
| team | team abbrev / "Team" | `tabs/TeamTab.tsx` | KEEP. Becomes "Today" (see section 7) |
| me | Me | `tabs/MeTab.tsx` | QUESTION → rework. It is a recovery + nutrition + streak dashboard (`MeTab.tsx:195-286,170-193,357-403`). Strip those, keep profile + recent workouts, or merge into a Progress tab |
| performance | Performance | `tabs/PerformanceTab.tsx` | QUESTION → rework into "Plan" (my plan calendar + team erg assignments). Almost every row is CUT |
| competition | Compete | `tabs/CompetitionTab.tsx` | Rework. Global leaderboard CUT, Race (H2H) KEEP as team rooms only, Regattas KEEP |
| more | More | `tabs/MoreTab.tsx` | Rework (rows below) |
| settings | Settings | `tabs/SettingsTab.tsx` | KEEP (rows below) |

Legacy section-to-tab map `Dashboard.tsx:71-88` (`SECTION_TO_TAB`). Used by the product tour and the `navigate_to_live_erg` event. Its `calculators`, `live`, `friends`, `community` and `coaches-hub` entries become dead. Update it when the tabs change.

### 3b. Athlete Performance tab rows — `PerformanceTab.tsx`
| Row | Lines | Component | Status |
|---|---|---|---|
| Live Erg / Connect PM5 block | 263-298 | `LiveErgView` | CUT (solo). See dependency section for the assignment path |
| MY PLAN chip strip → "AI Training Plan" | 301-344, 243 | `WorkoutPlanSection` | KEEP (personal plan generator + calendar for athletes on a team) |
| AI Tools: 2K Predictor | 59 | `ErgPredictor` | CUT |
| AI Tools: Technique Critique | 60 | `CritiqueSection` | CUT |
| AI Tools: AI Coach Chat | 61 | `AskSection` | CUT |
| AI Tools: Workout Comparison | 62 | `ComparisonSection` | CUT |
| Calculators (5 rows) | 65-74 | `CalculatorsSection` | CUT |
| Log a Workout: Log Erg | 81 | `ErgWorkoutSection` | QUESTION. A solo manual log. Recommend CUT. Team results flow through assignments, C2 sync and coach ErgScoreManager |
| Log: Multi-Piece | 82 | `MultiPieceSession` | QUESTION → CUT |
| Log: Strength | 83 | `MultiSetStrengthForm` | QUESTION → CUT (calls `generate-strength`) |
| Log: Cross Training | 84 | `CrossTrainingSection` | QUESTION → CUT |

### 3c. Athlete Team tab sections — `TeamTab.tsx:829-886`
| Section | Lines | Status |
|---|---|---|
| JoinTeamState (no team) | 44-124, 890-895 | KEEP. This is the join-code UI to reuse for the gate |
| Attendance check-in | 128-274 | KEEP |
| Today's Workout | 278-355 | KEEP |
| Lineup (published) | 359-440 | KEEP |
| Roster | 444-535 | KEEP |
| Recovery card → `RecoveryDashboard` sheet | 539-615 | CUT. Replace with `WellnessCheckin` (team wellness) |
| Nutrition card → `MealPlanTab` sheet | 619-686 | CUT |
| Messages → `MessageBoard` (`team_messages`) | 690-748 | KEEP feature, but switch to `TeamMessageBoard` (`team_board_posts`) so coach moderation applies |
| Regattas | 752-825 | KEEP |
| Cox "Log Practice" → `PracticeDetail` | 862-883 | KEEP |

### 3d. Athlete More tab — `MoreTab.tsx:33-42`
| Row | Component | Status |
|---|---|---|
| Regattas | `RegattasSection` | KEEP (duplicated on Compete) |
| Recruiting Profile | `RecruitingProfileSection` | KEEP (recruiting hub, athlete side) |
| Connected Apps | `Concept2Section` + `WhoopConnectSection` + `HealthKitConnect` | Keep Concept2. CUT Whoop. HealthKit is a "coming soon" stub (`HealthKitConnect.tsx`): CUT |
| Achievements | `AwardsSection` (streaks, friends, `StreakFreeze`) | QUESTION → CUT (individual streaks/badges) |
| Weekly Challenges | `WeeklyChallengeSection` | QUESTION → CUT (community, non-team) |
| Nutrition | `MealPlanTab` | CUT |
| H2H Racing | `RaceSection` | KEEP as team H2H. Deduplicate with Compete |
| Devices | `DeviceSection` (solo PM5 pairing + auto-save, HR strap) | QUESTION → CUT. RaceSection connects the PM5 itself via `BleContext.connectPM5` |

### 3e. Athlete Settings — `SettingsTab.tsx`
| Row | Lines | Status |
|---|---|---|
| My Profile (`ProfileEditPanel`) | 309-338 | KEEP |
| Role (`ChangeRoleSection`) | 341-352 | KEEP |
| Connected Apps | 253-261, 359-364 | Keep Concept2. Remove `WhoopConnectSection` (257) and `HealthKitConnect` (258) |
| Notifications | 248-252, 365-370 | KEEP |
| Privacy: Global leaderboard switch | 385-394 | CUT (global leaderboard is gone) |
| Privacy: Public profile, Athlete directory | 395-414 | KEEP (recruiting) |
| Achievements | 423, 267-271 | QUESTION → CUT |
| Account & Security | 424, 262-266 | KEEP |
| Danger zone / Sign out | 440-496 | KEEP |

Athlete header (`Dashboard.tsx:649-678`): NotificationBell is KEEP.

### 3f. Coach bottom bar — `CoachApp.tsx:120-124`
Today (`CoachTodayView`), More (`CoachMoreGrid`), Settings (`CoachSettings`). All KEEP.

### 3g. Coach More grid — `src/components/coach/CoachMoreGrid.tsx:32-106`
| Group | key | Label | Renders | Status |
|---|---|---|---|---|
| Coaching | lineups | Lineup Builder | `BoatLineupBuilder` | KEEP |
| Coaching | erg_assignments | Erg Assignments | `ErgAssignments` | KEEP |
| Coaching | seat_racing | Seat Racing | `SeatRacingAnalysis` | KEEP |
| Coaching | calendar | Practice Calendar | `TeamCalendar` | KEEP |
| Coaching | load (line 40) | Load Management | `LoadManagement` | CUT |
| Coaching | workout_comparison (41) | Workout Comparison | `WorkoutComparison` | CUT |
| Coaching | overview | Team Overview | `TeamOverview` | KEEP (contains Analyze Performance + Season Recap report) |
| Coaching | lineup_history | Lineup History | `LineupHistory` | KEEP |
| Coaching | practice_detail | Practice Detail | `PracticeDetail` | KEEP |
| AI Tools | race_optimizer | AI Lineup Optimizer | `RaceLineupOptimizer` | KEEP |
| AI Tools | coach_ai | Coach AI Assistant | `CoachAIAssistant` | KEEP |
| AI Tools | season_analytics | Analyze Performance | `MultiSeasonAnalytics` | KEEP (multi-season analytics). Label is misleading: "Analyze Performance" AI actually lives in TeamOverview |
| AI Tools | training_plan | Team Training Plan | `TeamTrainingPlanSection` | QUESTION. Duplicate generator: shows the plan and exports a PDF but never saves or pushes it (no insert in file). Recommend CUT in favor of GenerateTeamPlan |
| AI Tools | recruiting | Recruiting Gaps | `RecruitingGaps` | KEEP (recruiting hub) |
| Team Mgmt | settings | Season Management | `SeasonManager` + `BoatManager` | KEEP |
| Team Mgmt | parent_emails | Parent Emails | `ParentEmailSection` | KEEP |
| Team Mgmt | organization (66) | Athletic Director | **falls to TOD default → TeamOverview (bug)** | KEEP feature. Must wire `AthleticDirectorDashboard`/`OrganizationSection` |
| Team Mgmt | coaches | Add Coach | `CoachManagement` | KEEP |
| Team Mgmt | branding | Team Branding | `TeamBrandingSection` | KEEP |
| Program | recruiting_portal | Recruiting Hub | `RecruitingPortalSettings` | KEEP |
| Program | regattas | Regattas | **no TOD case → TeamOverview (bug)** | KEEP. Must wire `RegattasSection isCoach` |
| Program | depth | Equipment Inventory | `ProgramDepth` | KEEP (Organization plan: equipment) |
| Training Plans | import_team_plan | Import Team Plan | `ImportTeamPlan` | KEEP (spreadsheet import; reposition as "Enter your existing plan") |
| Training Plans | generate_team_plan_default (83) | Generate Plan — Default | `GenerateTeamPlan mode="default"` | KEEP. Rename "Generate Team Plan" |
| Training Plans | generate_team_plan_custom (84) | Generate Plan — My Style | `GenerateTeamPlan mode="custom"` | CUT (depends on philosophy upload) |
| Training Plans | team_plans | Team Plans | `TeamPlans` | KEEP |
| Training Plans | training_philosophy (86) | Training Philosophy | `TrainingPhilosophySection` | CUT |
| Results | erg_scores | Erg Scores | `ErgScoreManager` | KEEP |
| Results | leaderboard | Team Leaderboard | `TeamErgLeaderboard` | KEEP |
| Results | history | Workout History | `WorkoutHistory` | KEEP |
| Results | onwater | On-Water Results | `OnWaterResults` | KEEP |
| Results | boat_perf | Boat Performance | `BoatPerformanceHistory` | KEEP |
| Communication | messages | Direct Messages | `DirectMessages` (SafeSport) | KEEP |
| Communication | board | Message Board | `TeamMessageBoard` | KEEP |

(The "regattas" bug was confirmed: TOD has no `regattas` case either, `TeamOptimizationDashboard.tsx:134-174`.)

### 3h. Second and third coach nav surfaces (both must be filtered too)
- **TOD desktop sidebar + mobile horizontal tab strip**, driven by `SIDEBAR_ITEMS` in `src/components/dashboard/team-optimization/constants.ts:81-112`. These are visible when any More row opens TOD.
  - CUT entries: `workout_comparison` (96), `load` (98), `training_philosophy` (110).
  - QUESTION: `training_plan` (102).
- **CoachTodayView "More Tools" bottom sheet**: `CoachTodayView.tsx:290` (`SIDEBAR_ITEMS.filter(i => i.key !== "today")`) and `:642-659`. Same filtering applies. Filtering `SIDEBAR_ITEMS` once fixes both.
- **CoachSettings rows** (`CoachSettings.tsx:303-322`):
  - "Training Philosophy" (307) is CUT. It actually opens the Team Settings view (`:490`, mislabeled).
  - "Connected Apps" (321) and "Notifications" (320) are "coming soon" placeholders (`:634-642`). QUESTION: wire `NotificationSettings`, or hide.
  - Join code display/regenerate (`:513-532`, mutation `:128`), Coaching Staff invite (`:143`), Create Team (`:198`) and Leave/Delete team are KEEP.

### 3i. Other in-component navigation
- `navigate_to_live_erg` CustomEvent: emitter `AthleteErgAssignment.tsx:193`, listeners `Dashboard.tsx:200`, `PerformanceTab.tsx:236`.
- Product tour `src/components/tour/tourData.ts`: steps navTo `live`, `calculators`, `competition/leaderboard`, `coaches-hub` and `training/plan` reference cut features. Rewrite the steps or disable the tour (`Dashboard.tsx:553-556`).
- `CompetitionTab.tsx:213-235` links rows to `/athlete/:username`.
- `LeaderboardSection.tsx:23` → `/leaderboard` (component unreachable).
- `LandingPage.tsx:1646-1647` footer links "Regattas" and "Calculators" both go to `/dashboard`. Remove the "Calculators" link.
- `CoachTodayView.tsx` `onNavigate("lineups")` (403, 422, 484) → More section. KEEP.
- `TodayTab.tsx:784-793` onNavigate lineups/calendar/board/erg_assignments (unreachable view).

---

## 4. Components table

Legend: KEEP / CUT / QUESTION (with recommendation). UNREACH = no import path from `main.tsx` today.

### src/pages
| File | Status | Notes |
|---|---|---|
| AdminPage.tsx | KEEP | Internal cost monitor |
| AthleteProfile.tsx | KEEP* | Public profile for recruiting. Strip Whoop (`WhoopSection`) and follows in Phase 2 |
| Auth.tsx | KEEP | |
| CoachPage.tsx | KEEP | Coach shell wrapper. Re-wraps `TeamBrandingProvider` (already in App.tsx:297) |
| Coaches.tsx | KEEP | Marketing for coaches |
| Concept2Callback.tsx | KEEP | |
| Dashboard.tsx | KEEP | Athlete shell. Gate goes here |
| DirectoryPage.tsx | QUESTION | Keep as recruiting, or cut |
| Index.tsx | UNREACH | Dead legacy landing page |
| LandingPage.tsx | KEEP | Copy rewrite |
| LeaderboardPage.tsx | CUT | Global leaderboard |
| NotFound.tsx | KEEP | |
| PersonalRecordsPage.tsx | QUESTION → CUT | Personal PRs |
| PricingPage.tsx | KEEP | Copy rewrite (section 10) |
| PrivacyPolicy.tsx / TermsOfService.tsx | KEEP | |
| RecruitingPortalPage.tsx | KEEP | |
| RegattaPage.tsx | KEEP | |
| TeamPortalPage.tsx | KEEP | |
| WhoopCallback.tsx | CUT | Route redirects |

### src/components (root)
| File | Status | Notes |
|---|---|---|
| AppStoreBanner.tsx | KEEP | Both shells |
| ErrorBoundary.tsx | KEEP | |
| PullToRefresh.tsx | KEEP | |
| NavLink.tsx, ThemeToggle.tsx, WorkoutDisplay.tsx, WorkoutForm.tsx | UNREACH | Dead |

### src/components/coach
| File | Status | Notes |
|---|---|---|
| CoachApp.tsx | KEEP | Coach shell |
| CoachMoreGrid.tsx | KEEP | Remove CUT rows |
| CoachSettings.tsx | KEEP | Remove Training Philosophy row |
| GenerateTeamPlan.tsx | KEEP | Default mode only |
| ImportTeamPlan.tsx | KEEP | Spreadsheet import (see risk: xlsx is read as text) |
| TeamPlans.tsx | KEEP | |
| CoachProfile.tsx | UNREACH | Dead |

### src/components/dashboard/tabs
| File | Status | Notes |
|---|---|---|
| TeamTab.tsx | KEEP | Becomes athlete Today. Drop Recovery/Nutrition cards. Swap MessageBoard → TeamMessageBoard. Add WellnessCheckin |
| MeTab.tsx | QUESTION | Rework (strip recovery, nutrition, streak) or replace |
| PerformanceTab.tsx | QUESTION | Rework into Plan tab (WorkoutPlanSection + assignments) |
| CompetitionTab.tsx | KEEP* | Remove `GlobalVerifiedLeaderboard` (252-396) and segmented control (407-428). Keep RaceSection + Regattas |
| MoreTab.tsx | KEEP* | Trim rows per section 3d |
| SettingsTab.tsx | KEEP* | Trim rows per section 3e |
| types.ts | KEEP | |

### src/components/dashboard (top level)
| File | Status | Notes / importers |
|---|---|---|
| AccountSection.tsx | KEEP | SettingsTab |
| AlumniNetworkSection.tsx | UNREACH / QUESTION | Dead |
| ApiCostDashboard.tsx | UNREACH | Dead (AdminPage is the live one) |
| AskSection.tsx | CUT | Personal AI chat (PerformanceTab) |
| AthleteComparisonSection.tsx | UNREACH | Dead |
| AthleticDirectorDashboard.tsx | KEEP, UNREACH | **Must be wired** (AD dashboard) |
| AwardsSection.tsx | QUESTION → CUT | Streaks, badges, friends (More, Settings) |
| CalendarHeatmap.tsx | KEEP | AthleteProfile |
| ChangeRoleSection.tsx | KEEP | |
| CoachComparison.tsx | UNREACH | Dead |
| CollegeTargetsSection.tsx | UNREACH / QUESTION | Dead (recruiting adjacent) |
| CombineSection.tsx | UNREACH | Dead |
| ComparisonSection.tsx | CUT | Personal workout comparison (friends) |
| Concept2Section.tsx | KEEP | C2 sync |
| CritiqueSection.tsx | CUT | Technique critique |
| CrossTrainingSection.tsx | QUESTION → CUT | Solo log |
| CustomMealLogger.tsx | CUT | Nutrition (via MealPlanTab) |
| DailyMotivation.tsx | UNREACH | Dead |
| DashboardCommunityFeed.tsx | UNREACH | Dead (personal community feed) |
| DashboardHome.tsx | UNREACH | Dead legacy home |
| DeviceSection.tsx | QUESTION → CUT | Solo PM5/HR pairing (More) |
| DirectorySection.tsx | UNREACH | Dead |
| EmailNotificationSettings.tsx | KEEP | Inside NotificationSettings |
| EmbeddedAIChat.tsx | UNREACH / CUT | Dead |
| ErgPredictor.tsx | CUT | |
| ErgWorkoutSection.tsx | QUESTION → CUT | Solo manual log |
| FoodDatabase.tsx | CUT | Nutrition |
| ForceCurveCanvas.tsx | UNREACH | Dead. Not used by RaceSection or LiveErgView |
| ForceCurvePostWorkout.tsx | UNREACH | Only HistorySection (dead) |
| FriendsSection.tsx | UNREACH / CUT | Friends |
| GenerationProgress.tsx | KEEP | WorkoutPlanSection, TeamWorkoutPlanSection |
| GlobalLeaderboard.tsx | UNREACH / CUT | |
| GoalsSection.tsx | UNREACH / CUT | Personal goals |
| HealthKitConnect.tsx | CUT | Stub |
| HistorySection.tsx | UNREACH | Dead. Only consumer of RacePaceBoat, ForceCurvePostWorkout, ShareWorkoutDialog, WorkoutAnnotations |
| Leaderboard.tsx | KEEP | Team-scoped, used in TeamOverview |
| LeaderboardSection.tsx | UNREACH | |
| LiveErgView.tsx | CUT (solo) / QUESTION | Keep only if PM5 assignment logging stays. See section 5 |
| MealPlanSection.tsx | UNREACH / CUT | |
| MealPlanTab.tsx | CUT | Nutrition (TeamTab, MoreTab) |
| MessageBoard.tsx | QUESTION → retire | Uses `team_messages`/`friend_messages`. Replace in TeamTab with TeamMessageBoard |
| MultiPieceSession.tsx | QUESTION → CUT | |
| MultiSetStrengthForm.tsx | QUESTION → CUT | |
| MySubmissions.tsx | UNREACH | |
| NotificationBell.tsx | KEEP | |
| NotificationSettings.tsx | KEEP | |
| OrganizationSection.tsx | KEEP, UNREACH | **Must be wired** (Organization plan: multi-team, board report) |
| PercentileRankBadge.tsx | UNREACH | |
| PerformanceSection.tsx | UNREACH | Personal analyze-performance |
| PostWorkoutScreen.tsx | Follows LiveErgView | Only LiveErgView imports it |
| PrintableWeeklyPlan.tsx | KEEP | WorkoutPlanSection |
| ProfileEditPanel.tsx | KEEP | |
| ProfileSection.tsx, PublicProfileSection.tsx | UNREACH | |
| RacePaceBoat.tsx | UNREACH | Only HistorySection (dead). **Not** needed by team H2H |
| RaceSection.tsx | KEEP | Team H2H. Remove matchmaking card |
| RecoveryDashboard.tsx | CUT | Personal recovery (TeamTab sheet). Imports WhoopSection |
| RecoverySection.tsx | UNREACH / CUT | |
| RecruitEmailSection.tsx, RecruitmentSection.tsx | UNREACH / QUESTION | Old athlete recruiting tools |
| RecruitingProfileSection.tsx | KEEP | Athlete recruiting profile |
| ReferralSection.tsx | UNREACH | |
| ShareWorkoutDialog.tsx | UNREACH | |
| SplitCalculator.tsx | UNREACH / CUT | |
| SpreadsheetUpload.tsx | KEEP / QUESTION | Used by WorkoutPlanSection (personal) and TeamWorkoutPlanSection. See section 6 |
| StreakFreeze.tsx | CUT | Via AwardsSection |
| StreakWidget.tsx | UNREACH / CUT | |
| StrengthProgramSection.tsx, StrengthWorkoutSection.tsx | UNREACH | |
| SubmitVerifiedTime.tsx, TimeVerificationAdmin.tsx | UNREACH | Global leaderboard verification |
| TeamAnalytics.tsx | KEEP | TeamOverview |
| TeamGoals.tsx | KEEP | TeamOverview (team goals, not personal) |
| TeamWorkoutPlanSection.tsx | QUESTION | In TeamOverview. Generates a plan with the **coach's** user_id via generate-workout, then shares it through plan_shares. A third, redundant team-plan path. Recommend removing it from TeamOverview |
| TeamsSection.tsx | UNREACH | Has the original JoinTeamCard |
| TodaysWorkouts.tsx | UNREACH | |
| WeeklyChallengeSection.tsx | QUESTION → CUT | |
| WeeklyChallengeWidget.tsx | UNREACH | |
| WhoopConnectSection.tsx | CUT | |
| WhoopSection.tsx | CUT | RecoveryDashboard, AthleteProfile |
| WorkoutAnnotations.tsx | UNREACH | |
| WorkoutBuilderModal.tsx | Follows LiveErgView | |
| WorkoutFeedback.tsx | Follows solo log components | |
| WorkoutPlanSection.tsx | KEEP | Personal plan generator + calendar (`PlanCalendarView` 1023). Strip friends-share (`SharePlanDialog` 686-731, friendships query 1281-1293) and MealBlock (458-484) |
| WorkoutShareCard.tsx | Follows PostWorkoutScreen/HistorySection | |
| calculators/CalculatorsSection.tsx | CUT | |

### src/components/dashboard/team-optimization (all KEEP unless noted)
| File | Status | Notes |
|---|---|---|
| TeamOptimizationDashboard.tsx | KEEP | Add `organization`/`regattas` cases. Remove load, workout_comparison and training_philosophy cases |
| constants.ts | KEEP | Filter SIDEBAR_ITEMS |
| CoachTodayView.tsx | KEEP | Coach Today |
| TodayTab.tsx | UNREACH (practically) / QUESTION | Old athlete team-Today. Harvest parts (erg assignments today, team events) for the new athlete Today |
| AthleteTeamsView.tsx, AthleteTeamTab.tsx | UNREACH (practically) / QUESTION | Old athlete team UI. Its sub-components are KEEP |
| AthleteErgAssignment.tsx | KEEP | Athlete assignment detail + manual log |
| ErgAssignments.tsx, ErgAssignmentResults.tsx, ErgWorkoutBuilder.tsx, CoxswainErgLogger.tsx | KEEP | |
| AttendancePrompt.tsx | UNREACH | Only DashboardHome (dead). Attendance is in TeamTab |
| BoatLineupBuilder, BoatManager, LineupHistory, BoatPerformanceHistory | KEEP | |
| CoachAIAssistant | KEEP | |
| CoachManagement | KEEP | Coach invites/staff |
| CoxRatings, DrillTracker, PieceTracker, PracticeVideoUpload, PracticeDetail | KEEP | Cox Log Practice |
| DirectMessages | KEEP | SafeSport |
| ErgScoreManager, TeamErgLeaderboard, WorkoutHistory, OnWaterResults | KEEP | |
| LoadManagement | CUT | Load management + fatigue heatmap |
| MultiSeasonAnalytics, SeasonManager | KEEP | |
| ParentEmailSection | KEEP | |
| ProgramDepth | KEEP | Equipment inventory |
| RaceLineupOptimizer, SeatRacingAnalysis | KEEP | |
| RecruitingGaps, RecruitingPortalSettings | KEEP | |
| TeamBrandingSection | KEEP | |
| TeamCalendar, TeamEventModal | KEEP | |
| TeamMessageBoard | KEEP | Moderated board |
| TeamOverview | KEEP | Analyze performance (`invokeAI("analyze-performance")` :60) and season recap (`generate-season-report` :107) |
| TeamTrainingPlanSection | QUESTION → CUT | Non-persisting duplicate |
| TrainingPhilosophySection | CUT | Upload UI |
| WellnessCheckin | KEEP, UNREACH | **Must be wired** into athlete Today |
| WorkoutComparison | CUT | |

### Other folders
| File | Status | Notes |
|---|---|---|
| coaches-hub/* (10 files) | UNREACH / QUESTION | College-coach recruit discovery. No entry point. Leave unwired unless "recruiting hub" should include it |
| forum/* (4 files) | UNREACH / CUT | Community forum |
| regattas/RegattasSection, MyRegattas, RecentRegattas, RegattaSearch, UpcomingRegattas | KEEP | |
| regattas/ClubSearch, RegattaResultsView | UNREACH | |
| landing/ThreeBackgrounds.tsx | KEEP | LandingPage |
| tour/TourContext, TourOverlay, WelcomeModal, tourData | QUESTION | Rewrite steps or disable |
| ui/* | KEEP | shadcn primitives |

### Hooks / lib / context (dependency-relevant)
| File | Status | Notes |
|---|---|---|
| context/BleContext.tsx | KEEP | Needed by RaceSection (and LiveErgView). Mounted app-wide in App.tsx:295 |
| context/TeamBrandingContext.tsx | KEEP | Team branding |
| lib/ble.ts | KEEP | RaceSection, BleContext |
| lib/ergFormat.ts | KEEP | RaceSection + many |
| lib/forceCurve.ts, lib/pm5Control.ts | Follow LiveErgView | |
| lib/forceCurveDraw.ts | UNREACH | |
| lib/planDates.ts, lib/planSchema.ts | KEEP | Plan calendar |
| lib/aiInvoke.ts, lib/api.ts | KEEP | |
| hooks/usePM5Bluetooth.ts | UNREACH | Not used by H2H |
| hooks/useTeamRole.ts, useAIAction.ts, use-mobile.tsx | UNREACH | |
| hooks/usePushNotifications.ts | KEEP | |

### mobile/ (Expo)
`mobile/` is a separate Expo app with its own `app/(tabs)` (index, training, performance, teams, more), `live-erg.tsx`, `calculators.tsx` and its own `@/` alias (`mobile/babel.config.js:13-20`, pointing to `./`). It **does not import from `src/`**. Out of scope. It will drift from the web cut list. `crewsync-mobile-clean/` is another standalone app, also out of scope.

---

## 5. Dependencies that must be kept

**Team H2H racing** (`RaceSection.tsx`) needs:
- `src/context/BleContext.tsx` and its `<BleProvider>` in `App.tsx:295`. Used for `ergDeviceId`, `ergConnected`, `connectPM5` and `disconnectPM5`.
- `src/lib/ble.ts` (`initBle`, `toDataView`, `parseCharacteristic`).
- `src/lib/ergFormat.ts` (`csToInterval`).
- `@capacitor-community/bluetooth-le` and `@capacitor/core`.
- recharts.
- Tables: `race_rooms`, `race_participants`, `race_queue` (queue only for matchmaking), and `erg_workouts` (saves `workout_type: "race"`).
- It does **not** depend on LiveErgView, RacePaceBoat, ForceCurveCanvas, ForceCurvePostWorkout, ErgWorkoutSection, DeviceSection or `usePM5Bluetooth`. All of those can be cut without affecting H2H.
- Caveat: room codes are not team-scoped (`joinRoom` looks up `race_rooms.room_code` globally, `:349-350`). "Team" H2H is team-only by convention. Restricting it would need a DB change, which is out of scope.

**Team erg assignments and results** need:
- `ErgAssignments`, `ErgWorkoutBuilder`, `ErgAssignmentResults`, `AthleteErgAssignment`, `CoxswainErgLogger`, `constants.ts` (`formatSplit`, `displayName`, `getFatigueColor`).
- `ui/TimeInput`.
- recharts.
- `invokeAI("analyze-workouts")` (ErgAssignmentResults).
- Tables: `erg_assignments`, `erg_assignment_results`, `erg_number_assignments`, `wellness_checkins`, `attendance`, `coach_athlete_messages`, `push_tokens`.
- The manual log path has no BLE dependency.
- **PM5 path (optional):** `AthleteErgAssignment.launchPM5` (192-196) → `Dashboard.tsx:190-202` → `PerformanceTab.tsx:234-238` → `LiveErgView`, which needs `PostWorkoutScreen`, `WorkoutBuilderModal`, `WorkoutShareCard` (via PostWorkoutScreen), `lib/forceCurve.ts`, `lib/pm5Control.ts`, `lib/ble.ts`, `lib/ergFormat.ts`, `lib/design-system.ts` and `BleContext`.
  - Because LiveErgView ignores the assignment context, recommend one of:
    - (a) hide "Log with PM5" for now, or
    - (b) keep LiveErgView mounted only behind the assignment event. Move the listener from PerformanceTab into the new Plan/Today tab and never show a standalone "Live Erg" row.
  - Linking the result to `erg_assignment_results` would be new feature work.

**Team results via Concept2**
- `Concept2Section.tsx`, `Concept2Callback.tsx`, `lib/api.ts` (`c2Connect`, `c2Sync`, `c2Disconnect`), and the `App.tsx:102-125` native deep-link branch.
- C2 data lands in `erg_workouts`/`erg_scores`, which `TeamErgLeaderboard` reads. It is not linked to assignments.

**Wellness (team)**
- `WellnessCheckin.tsx` (write) needs `lib/dateUtils.ts` and table `wellness_checkins`.
- Coach-side readers: `ErgAssignmentResults.tsx:74-90`, `LineupHistory.tsx:258-280`, `BoatLineupBuilder.tsx:139-160`.
- Removing `RecoveryDashboard`/`RecoverySection` does not affect these.

**Other shared pieces cut features touch**
- `MessageBoard.tsx` is imported by `FriendsSection` (dead) and `TeamTab`. Safe to retire after the swap.
- `NotificationSettings` is imported by `FriendsSection`/`ProfileSection` (dead) and `SettingsTab`. KEEP.
- `GenerationProgress` is shared by both plan sections. KEEP.
- `SpreadsheetUpload` is shared by WorkoutPlanSection and TeamWorkoutPlanSection.
- `WhoopSection` is imported by `AthleteProfile.tsx:21`. Removing Whoop UI means editing AthleteProfile, not just deleting nav.
- `MeTab` reads `whoop_recovery`, `sleep_entries`, `water_entries`, `meal_plans` and `food_log`. Its recovery and nutrition sections must be removed together with the CUT components, or MeTab will keep showing cut data.
- Dashboard midnight invalidation (`Dashboard.tsx:212-222`) references recovery and water query keys. Harmless.

---

## 6. Training plans and philosophy fallback

### Team plan generator (coach)
- **UI:** `src/components/coach/GenerateTeamPlan.tsx`, mounted by `CoachApp.tsx:167-172` (More rows `generate_team_plan_default`/`_custom`).
- **Call:** `invokeAI("generate-team-plan", { team_id, coach_id, weeks, intensity, goal, goal_date, use_custom_philosophy })` (`GenerateTeamPlan.tsx:58-68`).
- **Edge function** `supabase/functions/generate-team-plan/index.ts`:
  - The system prompt defaults to the hardcoded `DEFAULT_SYSTEM_PROMPT` (`:47-68`, set at `:255`).
  - Only when `use_custom_philosophy` is true does it read table `team_training_philosophy.philosophy` (JSON) by `team_id` (`:258-271`). If that row is missing it **silently keeps the default** (`:265`).
  - It does **not** read `default_training_philosophy`.
  - Output goes into `team_plans` (`:276-290`). The plan is then personalized per athlete by best 2k from `erg_scores` (fallback 450s), and each athlete's `workout_plans` row is deleted and re-inserted with `coach_plan_id` and `is_coach_assigned: true` (`personalizePlanForTeam`, `:172-221`).
- **Fallback status: YES (server).** UI block: custom mode with no philosophy disables Generate (`GenerateTeamPlan.tsx:48-49`, warning `:122-129`, disabled `:212`) and tells the coach to "Upload your training philosophy in Team Settings".
- **Change needed (UI only):**
  - Remove the "Generate Plan — My Style" row (`CoachMoreGrid.tsx:84`) and the `generate_team_plan_custom` branch (`CoachApp.tsx:170-172`).
  - Optionally, if a team already has an uploaded philosophy, default mode could pass `use_custom_philosophy: true` automatically. The server already falls back, so this is safe.

### Team Training Plan (second, older generator)
- `TeamTrainingPlanSection.tsx` (More → "Team Training Plan") calls `generate-team-training-plan` in 4-week chunks (`:97-108`).
- Edge fallback chain (`generate-team-training-plan/index.ts:94-124`): `team_training_philosophy.philosophy.system_prompt` → `default_training_philosophy.system_prompt` where `is_default=true` → hardcoded `FALLBACK_PHILOSOPHY` (`:14-27`). **Fallback: YES.**
- The UI renders the plan and can export a PDF, but never persists or pushes it. Recommend CUT as redundant.

### Personal plan generator + calendar (athlete on a team)
- `WorkoutPlanSection.tsx` (Performance → MY PLAN) calls `generateWorkoutStream` (`src/lib/api.ts:135`) → edge `generate-workout` (`WorkoutPlanSection.tsx:1339`).
- It inserts `workout_plans` with `start_date` = Monday (`:1408-1417`). The calendar is `PlanCalendarView` (`:1023`), with ICS export at `:937-997`. The Performance tab chip strip reads the newest `workout_plans` row (`PerformanceTab.tsx:203-230`) through `lib/planDates.ts` and `lib/planSchema.ts`.
- Edge philosophy (`generate-workout/index.ts:640-677`):
  - looks up the athlete's team via `team_members` (`:645`)
  - → `team_training_philosophy.philosophy.system_prompt` (`:652-662`)
  - → `default_training_philosophy.system_prompt` (`:663-670`)
  - → `FALLBACK_PHILOSOPHY` (`:62`, applied `:677`).
- **Fallback: YES.** An athlete on a team automatically inherits the coach's uploaded philosophy when one exists.
- Also reads `user_goals` (`WorkoutPlanSection.tsx:1337`, edge `:642`). Cutting the personal goals UI leaves that row empty, which is harmless.
- Note: team-pushed plans (generate-team-plan, import-team-plan, TeamPlans activate) insert `workout_plans` **without `start_date`**, so the calendar anchors on `created_at`. See `lib/planDates.ts`.

### Spreadsheet import (coach entering an existing plan)
- **Canonical: `ImportTeamPlan.tsx`** (More → "Import Team Plan", `CoachApp.tsx:164-166`).
  - Reads the file with `FileReader.readAsText` (`:41-46`) → `invokeAI("import-team-plan", { team_id, coach_id, file_content, file_name, title })`.
  - Edge `import-team-plan/index.ts`: AI parse, insert into `team_plans` (`:285-299`), then per-athlete `workout_plans` (`:67-125`).
  - **No philosophy involvement.**
  - **Bug/risk:** the accepted types include `.xlsx/.xls` (`ImportTeamPlan.tsx:~113`), but the file is read as text. The binary xlsx becomes garbage, and the edge function does no XLSX parsing (`file_content` is used raw at `:193`). By contrast, `analyze-training-philosophy/index.ts:56-71` does parse XLSX through esm.sh xlsx.
  - Fix later: client-side XLSX → CSV conversion, or restrict accept to `.csv,.txt`.
- **Secondary: `SpreadsheetUpload.tsx`.**
  - Client CSV parse, or image → `parse-workout-image`.
  - Inserts into `workout_plans` for the uploader, plus `plan_shares` to `teamId` if one is given.
  - Used in `TeamWorkoutPlanSection.tsx:239` (inside TeamOverview) and `WorkoutPlanSection.tsx:~1550` (athlete personal, no teamId).
  - Recommend: keep it in the athlete's personal plan only if desired (QUESTION). Coaches should be directed to ImportTeamPlan.
- `TeamPlans.tsx` activate (`:55-104`) pushes **un-personalized** `plan_data` and inserts `workout_plans` rows for other users from the client. That may hit RLS; verify.

### Philosophy storage
- Table `team_training_philosophy`: columns `team_id` (unique), `coach_id`, `philosophy` (JSON incl. `system_prompt`), `raw_file_url`, `summary`, `updated_at` (`analyze-training-philosophy/index.ts:125-128`; migration `supabase/migrations/20260524000001_team_training_philosophy.sql`).
- Storage bucket `training-files` (`TrainingPhilosophySection.tsx:69-70`).
- Default table `default_training_philosophy(system_prompt, is_default)` (migration `20260524000000_default_training_philosophy.sql`, later trimmed by `20260524000003/4`, `20260525000001`).

**Conclusion: no fallback needs to be added to any edge function.** The only required edits are UI:
- `CoachMoreGrid.tsx:84` and `:86`
- `CoachApp.tsx:170-172`
- `CoachSettings.tsx:307` (Training Philosophy row)
- `constants.ts:110`
- `TeamOptimizationDashboard.tsx:163`
- `GenerateTeamPlan.tsx:100-102` (description text referencing "uploaded training philosophy")

---

## 7. Team gate findings

**How "on a team" is determined (athlete shell)**
- `Dashboard.tsx:350-359`: `useQuery(["user-team-memberships"])` → `supabase.from("team_members").select("team_id").eq("user_id", user.id)`. Then `teamsLoaded`/`hasTeam` at `:363-364`.
- The team id, name and color passed to tabs come from **`TeamBrandingContext`** (`src/context/TeamBrandingContext.tsx:109-140`). It resolves coach-owned team (`teams.coach_id`) first, then the first `team_members` row, and caches in localStorage.
  - **Risk:** the Step 3 effect (`:144-163`) returns early when `teamData` is null, so a stale cached `teamId` survives leaving a team.
  - `TeamTab` gates on `props.teamId` (`TeamTab.tsx:890-895`, from branding), not on `hasTeam`. The gate should key off `hasTeam` from `team_members`, and the branding cache should be cleared when it is null.
- Coaches are routed away before the gate (`Dashboard.tsx:253-260` → `/teams/today`).
- `src/hooks/useTeamRole.ts` exists but is unused. It is role only, not membership.

**Where the athlete shell renders:** `src/pages/Dashboard.tsx`
- Tab bar `:471-478`
- `renderActiveTab` `:480-497`
- Shell JSX `:552-744`
- **Existing no-team screen `:500-550`** (`showJoinOnboarding`)

**Current leaks that allow solo use**
1. "Explore the App" button `Dashboard.tsx:535-544` sets `onboarding_complete` and lands on Performance.
2. Tab init `:378-389`: when `!hasTeam && onboardingComplete` → `setActiveTab("performance")` (`:385-386`). So any user with the localStorage flag, or who dismissed the card once, gets the full solo app.
3. The onboarding card only shows once per device (localStorage `onboarding_complete`, `:42`, `:365-369`).

**Gate recommendation (Phase 2)**
- In `Dashboard.tsx`, after `teamsLoaded`, `if (!hasTeam) return <JoinCodeScreen />`, regardless of `onboarding_complete`.
- Delete the Explore button.
- Keep sign-out and Settings→Role (so a coach who signed up as an athlete can switch).

**Existing join-code UI to reuse**
- `JoinTeamState` in `src/components/dashboard/tabs/TeamTab.tsx:44-124`. This is the cleanest: design-system styled, uses `useMutation`, and invalidates the right keys. Export it, or move it to its own file.
- Alternatives: the inline card in `Dashboard.tsx:500-550` (handler `:397-433`), and `JoinTeamCard` in `TeamsSection.tsx:21` (unreachable).
- All three call RPC `join_team_by_code(p_code)`, which returns `{team_id, team_name}`.
- After a join, also invalidate `global-team-branding` (Dashboard does `:423`; TeamTab's JoinTeamState does not).
- Coach side: join codes are displayed and regenerated in `CoachSettings.tsx:513-532` (mutation `:128-141`, writes `teams.join_code`).

**Shared athlete views**
- `/athlete/:username`, `/regatta/:id`, `/team/:slug` and `/recruit/:slug` are public routes and will not be affected by the Dashboard gate.

---

## 8. Current navigation and Today views

**Coach**
- `CoachPage.tsx` handles auth and the role guard (non-coach → `/dashboard`, `:38-44`), then renders `CoachApp`.
- `CoachApp.tsx`:
  - Loads the primary team: owned via `teams.coach_id`, else `team_coaches` (`:42-88`).
  - Loads boats.
  - Header shows team name + date (`:241-251`). Bottom nav at `:277-319`.
  - `renderContent` `:126-231`:
    - `settings` → CoachSettings
    - `more` + `moreSection` → plan screens or `<TeamOptimizationDashboard initialSection>`
    - `today` → `CoachTodayView`
- **`CoachTodayView.tsx` (Coach Today)** is a flat sectioned list using `border-b` dividers and `label-caption` headers:
  1. **Workout** (`:306-394`): draft in `practice_entry_drafts`, publish to `practice_entries.workout_description` + `send-notification` type `workout_published`.
  2. **Lineups** (`:397-515`): today's `boat_lineups`, tap a seat to assign, publish via RPC `publish_lineup` + notification.
  3. **Roster** (collapsed, attendance from `attendance` + realtime, `:518-561`).
  4. **Messages** (collapsed `TeamMessageBoard`, `:564-599`).
  5. **More Tools** sheet from `SIDEBAR_ITEMS` (`:602-659`).
- TOD (`TeamOptimizationDashboard.tsx`) has its own season selector + sidebar (desktop) + horizontal tab strip (mobile) (`:176-287`). Inside the More tab this is a nested nav layer.

**Athlete**
- `Dashboard.tsx` is the 6-button bar (it says 5 in comments, but Settings makes 6).
- **Team tab = athlete Today** (`TeamTab.tsx` `TeamHome` `:829-886`), sections divided by `divide-y divide-border`: Attendance → Today's Workout (`team_daily_workouts` + `practice_entries`) → Lineup (published only, own seat highlighted) → Roster → Recovery (CUT) → Nutrition (CUT) → Messages → Regattas → Cox Log Practice.
  - Missing for the new Today: today's erg assignments (see `TodayTab.tsx:185-230` queries `erg_assignments`/`erg_assignment_results`), wellness check-in, team events (`team_events`, `TodayTab.tsx:116,228`) and the calendar.
- Legacy `TodayTab.tsx` (team-optimization) is the older athlete Today with weather (`teams.latitude/longitude`), `practice_attendance` (yes/no/maybe — **a different table** from `attendance`), lineups, erg assignments and events. Unreachable.

**Suggested Phase 2 IA**
- **Athlete:** Today (TeamTab + WellnessCheckin + today's assignments), Plan (WorkoutPlanSection calendar + ErgAssignments list), Team (calendar, leaderboard, board, DMs, roster), Race (team H2H + regattas), Settings.
- **Coach:** keep the 3 tabs and prune the More/SIDEBAR_ITEMS lists.

---

## 9. Design system notes

- **Tokens:** `src/styles/design-tokens.css`, imported at `src/index.css:1`. Dark palette:
  - `--canvas #08121F`, `--surface-1/2/3` (`#0D1929`/`#132036`/`#1A2C47`)
  - `--border rgba(255,255,255,.07)`, `--border-strong .14`
  - text primary/secondary/tertiary (`#FFF`/`#8A9FBB`/`#4E6580`)
  - `--accent #2272FF`, success/warning/danger
  - spacing 4px scale, radius 4/6/8/12, motion 120/200/300ms (`:25-82`)
- **Shadcn aliases:** `src/index.css:55-154` (`--background: var(--canvas)`, `--card: var(--surface-2)`, `--primary: var(--accent)`, `--muted-foreground: var(--text-secondary)`, and so on). `--team-color` is set dynamically by TeamBrandingProvider (`:59-60`).
- **Tailwind:** `tailwind.config.ts`. Colors map through `rgb(var(--x) / <alpha-value>)`. Extra classes `bg-surface-1/2/3`, `text-subtle` (= text-tertiary), `border-border-strong`, `bg-danger-subtle` (`:74-83`). `fontFamily.sans` is Space Grotesk (`:85-87`). Type scale xs 11 / sm 13 / base 15 / lg 17 / xl 20 / 2xl 24 / 3xl 32 / display 48 (`:92-101`). Radius keys at `:120+`.
- **TS mirror:** `src/lib/design-system.ts` (`colors`, `spacing`, `radius`, `motion`, `typeScale`, `fontFamily`, `recoveryColor`). Hand-synced.
- **Font:** Space Grotesk 300-700, loaded in `index.html:52` (also DM Serif Display for marketing). Proxima Nova `@font-face` in `src/index.css:30-53` is kept for LandingPage only (`public/fonts/proxima-nova-*.ttf`).
- **Patterns:**
  - `.label-caption` (11px uppercase tracking .06em text-tertiary) for section labels, in `design-tokens.css:98-105`.
  - `.data-value` (700, tabular-nums) for numbers, `:109-113`.
  - `.text-display` 48px, `:90-94`.
  - Row/divider pattern: `divide-y divide-border` sections (TeamTab `:836`, MeTab `:323`, CoachTodayView sections `border-b border-border`).
  - Grouped list rows: `rounded-lg bg-surface-2` or `bg-card` containers with `h-12` rows, `border-b border-border`, and a 16px `ChevronRight` in `text-subtle` with `strokeWidth={1.5}` (CoachMoreGrid `:120-139`, PerformanceTab `ToolGroup` `:386-415`, CoachSettings `ListRow` `:271`).
  - Icons are lucide at `strokeWidth={1.5}`. Touch targets `min-h-11`/`min-h-[44px]`.
- **Inconsistencies to fix:**
  - `App.tsx:294` ThemeProvider `forcedTheme="light"` (comment says light only), while tokens are dark-only.
  - `App.tsx:53-73` Splash `background: #FFFFFF`.
  - `index.html:55` body inline `background-color:#ffffff`.
  - `public/manifest.json`/`site.webmanifest` still use `background_color #ffffff`, `theme_color #1a1a2e` (index.html meta theme-color is `#08121F`).
  - SettingsTab, MoreTab and many legacy sections still use `Card` containers and `text-muted-foreground` instead of the row pattern.
- The `whoop-design` skill exists in the environment but is unrelated to this codebase's tokens; do not use it.

---

## 10. Marketing / meta / pricing files

- `index.html`: title and meta description "AI-Powered Rowing Training Platform … your AI-powered rowing coach providing personalized training plans" (`:6-7`), OG/Twitter (`:35-41`). Also an AdSense script (`:43-44`) and three.js CDN (`:47`). Rewrite to team-first copy.
- `public/manifest.json`: description "Train. Race. Recruit.", screenshots labeled "Dashboard with erg stats and recovery score", "Live PM5 tracking with force curves" and "Head-to-head erg racing". The referenced `/screenshots/*.png` and `/android-chrome-512x512.png` are not present in `public/`. Theme colors are the old light ones.
- `public/site.webmanifest`: old theme colors.
- `public/coach-quickstart.html`: static coach guide, linked from `Coaches.tsx:150,322`.
- `public/og-image.png`, `public/whooplogo.png` (Whoop asset, unused after the cut), `public/c2logo.png`, `public/robots.txt`, `public/sw.js`.
- `src/pages/LandingPage.tsx` (1692 lines, own light design system): nav `:24-28`, footer links `:1636-1650` (remove "Calculators" `:1647`), and "Verified scores only on the leaderboard" `:1048`.
- `src/pages/Coaches.tsx`: coaches marketing page (`/coaches`).
- `src/pages/PricingPage.tsx` (852 lines) lists cut features to remove or reword:
  - Whoop sync (`:93,327`)
  - Global leaderboard (`:94`)
  - Head-to-head racing (`:95,317`)
  - calculators (`:96`)
  - streaks (`:101`)
  - 2K predictor (`:121,283`)
  - recovery insights/modeling (`:127,147,284,328,330`)
  - meal plan generator (`:128`)
  - AI coaching assistant chat (`:130,153,274-275`)
  - Live erg view (`:319`)

  KEEP items already listed: "Team H2H racing" `:320`, "Season recap AI report" `:215,310`, "Progress reports" `:201`, "Parent weekly email reports" `:217`, board reporting `:252`, Organization Plan `:649`. Stripe checkout is at `:22-39` (do not touch the logic).
- `src/pages/Index.tsx`: dead legacy landing page.
- `crewsync-features.md` (repo root): feature list doc, likely stale after the rework.

---

## 11. Risks and open questions

1. **Athlete KEEP features are orphaned today** (erg assignments, wellness, team calendar, team leaderboard, moderated board, SafeSport DMs). Phase 2 must wire them in, not just cut. `AthleteTeamsView.tsx` is the reference wiring.
2. **Split message boards** (`team_messages` vs `team_board_posts`). Moderation and SafeSport expectations only hold on `team_board_posts`. Swapping the athlete UI hides existing `team_messages` history. Decide whether that history matters (a DB migration is out of scope).
3. **Two attendance tables:** `attendance` (TeamTab, CoachTodayView, ErgAssignmentResults) vs `practice_attendance` (legacy TodayTab, `publish_lineup` RPC per CoachTodayView comment `:223-226`). Confirm which one the Coach Today roster and attendance reports should use.
4. **CoachMoreGrid "Athletic Director" and "Regattas" rows render TeamOverview** (no TOD case). `AthleticDirectorDashboard` and `OrganizationSection` (full Organization plan) have **no entry point**. Wiring them is required by the KEEP list. The `invite-ad` and `generate-org-alerts` edge functions have no UI caller.
5. **"Progress reports":** no dedicated component found. Candidates: ParentEmailSection weekly emails, TeamOverview analyze-performance, `generate-athlete-summary` (only caller `PublicProfileSection`, which is dead). Clarify what "progress reports" means.
6. **PM5 assignment logging** depends on LiveErgView, and today it does not record against the assignment. Choose: hide it, or keep LiveErgView reachable only from assignments.
7. **Team H2H rooms are not team-scoped** (global room codes). Matchmaking removal is UI-only. `race_queue` stays in the DB.
8. **ImportTeamPlan xlsx bug** (read as text). If "spreadsheet import" is a headline coach feature, add client-side XLSX → CSV conversion (`xlsx` is already used server-side via esm.sh; check whether it is in package.json before adding it client-side), or restrict to CSV.
9. **TeamPlans activate** writes other users' `workout_plans` from the client, un-personalized. Possible RLS failure. Team-pushed plans lack `start_date`.
10. **Team gate correctness:** gate on `team_members` (`hasTeam`), not branding `teamId` (stale localStorage cache in `TeamBrandingContext.tsx:80-92,144-163`). There may be a flash: `hasTeam` true but branding `teamId` still null shows JoinTeamState inside TeamTab. Coxswains use the same shell and gate. Users with `user_type = organizer` (AD) currently land on `/dashboard` (athlete shell) because `getDestinationForUser` (`App.tsx:204-206`) only routes coach/head_coach. An AD without `team_members` would be blocked by the gate. Decide AD routing.
11. **MeTab and the athlete header** surface cut data (recovery, nutrition, streak, Whoop). AthleteProfile embeds `WhoopSection`. Cutting Whoop needs edits there, not just nav.
12. **Product tour** (`tourData.ts`) points at cut sections. `SECTION_TO_TAB` falls back to "me", so the tour won't crash but will show the wrong screens.
13. **Global leaderboard opt-in** (`profiles.leaderboard_opt_in`) is read only by SettingsTab, CompetitionTab and LeaderboardPage. `TeamErgLeaderboard` queries `erg_scores` by `team_id` with no opt-in filter (`TeamErgLeaderboard.tsx:40-51`), so removing the Settings switch is safe. Note: `erg_scores.team_id` must be set on scores for them to appear on the team leaderboard. C2-synced and LiveErg scores may not carry `team_id`; verify.
14. **`/leaderboard` is in `PUBLIC_PREFIXES`.** If it is replaced by a redirect element, signed-in users hitting it skip the role redirect. Make the redirect element role-aware.
15. **`mobile/` Expo app** will still expose cut features (calculators, live erg). It is out of scope but will diverge.
16. **Dark/light mismatch** (`forcedTheme="light"`, white splash/body/manifest) vs dark tokens. A cosmetic flash on load.
17. **Unclassified features needing a product call:** DirectoryPage, PersonalRecordsPage, AwardsSection/achievements, WeeklyChallenge, solo manual workout logging (ErgWorkoutSection etc.), coaches-hub (college recruiter discovery), forum, RecruitmentSection/CollegeTargets. Recommendation: CUT all, except Directory and coaches-hub, which could be folded into Recruiting Hub later.

---

## 12. Decisions taken for Phases 2-5 (resolving section 11)

- **Athlete tabs:** Today, Plan, Team, Settings. Me, Performance, Compete and More are removed. Their KEEP content moves:
  - Today: attendance, workout, my seat, today's plan session, assigned erg piece with result entry, team board and coach DMs, cox Log Practice.
  - Plan: the coach's team plan plus My Plan (WorkoutPlanSection).
  - Team: roster, calendar, team results, regattas, wellness check-in, and team H2H rooms.
- **Message board:** athletes switch to `TeamMessageBoard` (`team_board_posts`), the board coaches moderate. Old `team_messages` rows stay in the DB but are no longer shown.
- **PM5 "Log with PM5"** on assignments: hidden. LiveErgView is cut, and the PM5 path never recorded against the assignment. Manual result entry is the supported path.
- **Team H2H:** RaceSection keeps create/join room. The "Find a Race" matchmaking card is removed.
- **Athletic Directors:** `user_type = organizer` users bypass the join-code gate and get the AD dashboard (`AthleticDirectorDashboard`). The coach "Athletic Director" row opens a panel to invite an AD (`invite-ad` edge function) and list current ADs.
- **Organization:** the Organization group shows `OrganizationSection` only when the user has an `organization_admins` row.
- **Cut, no product call needed:** PersonalRecordsPage (route redirects), achievements, weekly challenges, solo manual logging (erg, multi-piece, strength, cross-training), Devices, HealthKit stub, coaches-hub, forum, TeamTrainingPlanSection (an older generator that never saves), Me tab.
- **Kept, not in nav:** `/directory` public page and `/athlete/:username` (recruiting surfaces). The Whoop UI is stripped from AthleteProfile.
- **Progress reports:** these are the parent weekly emails (ParentEmailSection) plus the TeamOverview Analyze Performance and Season Recap reports. Both are kept.
- **Spreadsheet import:** to be verified in Phase 4. The xlsx-read-as-text bug gets fixed client-side if xlsx parsing is available.

---

## 13. Phase 4 results (live project clmesnkdwohtvduzdgex, test team a005cba8)

Method: database-level end-to-end checks impersonating the real test coach and athletes (`set local role authenticated` plus JWT claims) inside transactions that were rolled back, so no test data persisted. The live UI and edge-function runs were skipped at the user's choice (no signed-in session).

| Flow | Result |
|---|---|
| Attendance: athlete check-in visible to coach; attendance is in the realtime publication | PASS |
| Workout draft hidden until published (practice_entry_drafts coach-only; athlete sees practice_entries after publish) | PASS |
| Lineup publish via publish_lineup RPC: athlete blocked, coach publishes 9 seats, republish OK, athlete sees seat. UI order C 8 7 6 5 4 3 2 1 (SEAT_ORDER) | PASS. Note: RLS lets athletes read unpublished lineups; the UI filters them out |
| Erg assignment through result entry: athlete sees the assignment, writes a result, coach reads it | PASS after fix. Coach "pending" pre-rows fail silently (no coach INSERT policy on erg_assignment_results), so the results view showed only submitters (1/1 = 100 percent). Fixed client-side: the view now lists every assigned athlete, synthesizing pending rows |
| Messaging: board post, reply, coach pin and moderation delete, athlete cannot delete a coach post, DMs both ways, other athletes cannot read a DM | PASS |
| Notifications: own rows only; workout_published and lineup_published rows exist from earlier live runs | PASS (send-notification itself not re-invoked) |
| Roster and join codes: join_team_by_code (case and space tolerant, wrong code and duplicate errors), coach regenerates code | PASS. **FAIL roster visibility**: athletes see only themselves (team_members RLS). Fix in `supabase/migrations/20261207000000_team_members_teammate_select.sql`, verified in a rollback, **not applied** |
| Team plan generation / athlete devices | Existing generated plans: 9 athlete rows each, in a shape the calendar reads. A fresh generation run was NOT executed (needs a signed-in coach) |
| Spreadsheet import | Fixed: xlsx/xls were read as text and sent as garbage. Now CSV/TSV/TXT with export instructions. A live import run was NOT executed |
| Personal plan generation | Code path unchanged apart from scope. A live run was NOT executed |
| Tier 2 (390px smoke of every kept feature) | NOT executed signed in. Signed out: landing at 390px renders, and removed routes redirect |
