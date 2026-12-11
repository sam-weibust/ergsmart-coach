import { planStartDate } from "@/lib/planDates";

/** Weeks array from a workout_plans.workout_data blob (three historical shapes). */
export function extractWeeks(workout_data: any): any[] {
  if (!workout_data) return [];
  if (Array.isArray(workout_data)) return workout_data;
  if (Array.isArray(workout_data?.plan)) return workout_data.plan;
  if (Array.isArray(workout_data?.weeks)) return workout_data.weeks;
  return [];
}

/**
 * Today's day entry of a plan, anchored to the plan's start_date (Monday of
 * week 1, falling back to the created_at week). Null when today is before the
 * plan starts or after it ends.
 */
export function planDayForToday(plan: { start_date?: string | null; created_at?: string | null; workout_data: any }) {
  const weeks = extractWeeks(plan.workout_data);
  if (weeks.length === 0) return null;
  const start = planStartDate(plan);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const diffDays = Math.round((today.getTime() - start.getTime()) / 86400000);
  if (diffDays < 0) return null;
  const weekIdx = Math.floor(diffDays / 7);
  const dayIdx = diffDays % 7;
  const week = weeks[weekIdx];
  if (!week) return null;
  const days: any[] = Array.isArray(week?.days) ? week.days : [];
  return {
    weekNumber: week?.week || weekIdx + 1,
    weekCount: weeks.length,
    phase: (week?.phase_label as string) || null,
    day: days[dayIdx] ?? null,
  };
}
