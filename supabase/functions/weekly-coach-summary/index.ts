/**
 * weekly-coach-summary
 *
 * Meant to run hourly on Sundays from a cron job (service role only). Once it
 * is 6 PM or later on Sunday in a team's time zone, the team's coaches get one
 * recap of the week: practices, attendance, new erg bests, and who missed two
 * or more practices. Tapping it opens the This week card in the app.
 *
 * Off by default: until the COACH_ALERTS_ENABLED secret is "true", a run is a
 * dry run that returns what it would send and writes nothing. Pass
 * {"force": true} to see the dry run on a day other than Sunday.
 */
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { getCaller, isCronCall } from "../_shared/callerAuth.ts";
import { addDays, localClock } from "../_shared/coach/time.ts";
import { buildWeeklySummary, mondayOf, weeklySummaryMessage } from "../_shared/coach/weeklySummary.ts";
import { excusedChecker } from "../_shared/coach/absences.ts";
import { alreadySent, claimAlert, coachAlertsEnabled, sendToCoaches, teamCoachIds } from "../_shared/coach/delivery.ts";

const json = (status: number, payload: unknown) =>
  new Response(JSON.stringify(payload), { status, headers: { "Content-Type": "application/json" } });

const SEND_AFTER_MINUTES = 18 * 60;

serve(async (req) => {
  const supabase = createClient(Deno.env.get("SUPABASE_URL") ?? "", Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "");
  const caller = await getCaller(req, supabase);
  if (!isCronCall(req) && caller?.kind !== "service") return json(401, { error: "Scheduled job or service role only" });

  const body = await req.json().catch(() => ({}));
  const force = body?.force === true;
  const live = coachAlertsEnabled() && !force;
  const now = new Date();
  const since = addDays(now.toISOString().slice(0, 10), -8);

  // Teams with any practice activity in roughly the last week.
  const [{ data: l }, { data: a }] = await Promise.all([
    supabase.from("boat_lineups").select("team_id").gte("practice_date", since).not("published_at", "is", null),
    supabase.from("attendance").select("team_id").gte("date", since),
  ]);
  const teamIds = [...new Set([...(l ?? []), ...(a ?? [])].map((r: any) => r.team_id).filter(Boolean))];

  const results: unknown[] = [];
  for (const teamId of teamIds) {
    try {
      const { data: team } = await supabase.from("teams").select("id, name, coach_id, time_zone").eq("id", teamId).single();
      if (!team) continue;
      const clock = localClock(now, team.time_zone);
      if (!force && (clock.weekday !== 0 || clock.minutes < SEND_AFTER_MINUTES)) continue;
      const weekStart = mondayOf(clock.date);
      const weekEnd = addDays(weekStart, 6);
      if (!force && (await alreadySent(supabase, teamId, weekStart, "weekly_summary"))) continue;

      const [{ data: members }, { data: lineups }, { data: checkIns }, { data: scores }, { data: absences }] = await Promise.all([
        supabase.from("team_members").select("user_id, profiles!inner(full_name, username, role)").eq("team_id", teamId),
        supabase.from("boat_lineups").select("id, practice_date, practice_start_time, published_at, seats")
          .eq("team_id", teamId).gte("practice_date", weekStart).lte("practice_date", weekEnd),
        supabase.from("attendance").select("user_id, date, status").eq("team_id", teamId)
          .gte("date", weekStart).lte("date", weekEnd),
        supabase.from("erg_scores").select("user_id, test_type, recorded_at, time_seconds, avg_split_seconds, total_meters")
          .eq("team_id", teamId).lte("recorded_at", weekEnd),
        supabase.from("planned_absences").select("user_id, start_date, end_date").eq("team_id", teamId)
          .lte("start_date", weekEnd).gte("end_date", weekStart),
      ]);
      const lineupDate = new Map((lineups ?? []).map((x: any) => [x.id, x.practice_date]));
      const { data: rsvpRows } = lineupDate.size
        ? await supabase.from("practice_attendance").select("lineup_id, user_id, status").in("lineup_id", [...lineupDate.keys()])
        : { data: [] as any[] };

      const summary = buildWeeklySummary({
        weekStart,
        through: clock.date,
        roster: (members ?? []).map((m: any) => ({
          user_id: m.user_id, name: m.profiles?.full_name || m.profiles?.username || "An athlete", role: m.profiles?.role,
        })),
        lineups: lineups ?? [],
        checkIns: checkIns ?? [],
        rsvps: (rsvpRows ?? []).map((r: any) => ({ user_id: r.user_id, status: r.status, date: lineupDate.get(r.lineup_id) })),
        ergScores: scores ?? [],
        isExcused: excusedChecker(absences ?? []),
      });
      if (summary.practiceDates.length === 0) continue;

      const coaches = await teamCoachIds(supabase, teamId, team.coach_id);
      const msg = weeklySummaryMessage(summary, team.name ?? "Your team");
      results.push({ team_id: teamId, week_start: weekStart, coaches: coaches.length, ...msg, sent: live });
      if (!live || coaches.length === 0) continue;
      if (!(await claimAlert(supabase, teamId, weekStart, "weekly_summary", coaches.length))) continue;
      await sendToCoaches(coaches, {
        ...msg, type: "coach_weekly_summary", data: { action: "open_weekly_summary", team_id: teamId, week_start: weekStart },
      });
    } catch (e) {
      console.error("[weekly-coach-summary] team", teamId, e);
      results.push({ team_id: teamId, error: String((e as Error)?.message ?? e) });
    }
  }

  console.log(`[weekly-coach-summary] live=${live} teams=${teamIds.length} summaries=${results.length}`);
  return json(200, { live, summaries: results });
});
