/**
 * Real app screenshots shown on the landing page.
 *
 * Captured screenshots go in public/landing/ (for example
 * public/landing/coach-today.png) and get added to this list. Only real
 * captures of the app belong here, never mockups. The landing page renders a
 * DeviceFrame for a key only when it is listed, so an empty list gives a clean
 * text-only layout.
 *
 * Keys the page looks for:
 *   coach-today  hero, the coach Today screen
 *   publish      step 1, coach publishes workout and lineup
 *   check-in     step 2, athletes check in
 *   results      step 3, erg results coming back
 */
export type LandingScreenKey = "coach-today" | "publish" | "check-in" | "results";

export interface LandingScreen {
  key: LandingScreenKey;
  /** Path under public/, e.g. "/landing/coach-today.png". */
  src: string;
  alt: string;
}

export const LANDING_SCREENS: LandingScreen[] = [];

export function getLandingScreen(key: LandingScreenKey): LandingScreen | undefined {
  return LANDING_SCREENS.find((s) => s.key === key);
}
