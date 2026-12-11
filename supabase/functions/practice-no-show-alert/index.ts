/**
 * practice-no-show-alert
 *
 * Meant to run every 5 minutes from a cron job (service role only). For each
 * team whose practice started 5 to 45 minutes ago, in the team's own time
 * zone, it sends the coaches one alert listing the athletes they expected who
 * have not checked in, with a tap that opens the no-show list in the app.
 *
 * Off by default: until the COACH_ALERTS_ENABLED secret is "true", a run is a
 * dry run that returns what it would send and writes nothing.
 */
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { getCaller, isCronCall } from "../_shared/callerAuth.ts";
import { localClock, timeToMinutes } from "../_shared/coach/time.ts";
import { excusedOn } from "../_shared/coach/absences.ts";
import { findNoShows, isNoShowWindow, noShowMessage, practiceStartMinutes } from "../_shared/coach/noShow.ts";
import { alreadySent, claimAlert, coachAlertsEnabled, sendToCoaches, teamCoachIds } from "../_shared/coach/delivery.ts";

const json = (status: number, payload: unknown) =>
  new Response(JSON.stringify(payload), { status, headers: { "Content-Type": "application/json" } });

serve(async (req) => {
  const supabase = createClient(Deno.env.get("SUPABASE_URL") ?? "", Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "");
  const caller = await getCaller(req, supabase);
  if (!isCronCall(req) && caller?.kind !== "service") return json(401, { error: "Scheduled job or service role only" });

  const live = coachAlertsEnabled();
  const now = new Date();
  // Practices can only have started in the last day; look at yesterday and today in UTC terms.
  const dates = [new Date(now.getTime() - 86_400_000), now].map((d) => d.toISOString().slice(0, 10));

  const { data: lineups, error } = await supabase
    .from("boat_lineups")
    .select("id, team_id, practice_date, practice_start_time, published_at, seats")
    .in("practice_date", dates)
    .not("published_at", "is", null)
    .not("practice_start_time", "is", null);
  if (error) return json(500, { error: error.message });

  const byTeam = new Map<string, any[]>();
  for (const l of lineups ?? []) byTeam.set(l.team_id, [...(byTeam.get(l.team_id) ?? []), l]);

  const results: unknown[] = [];
  for (const [teamId, teamLineups] of byTeam) {
    try {
      const { data: team } = await supabase.from("teams").select("id, name, coach_id, time_zone").eq("id", teamId).single();
      if (!team) continue;
      const clock = localClock(now, team.time_zone);
      const today = teamLineups.filter((l) => l.practice_date === clock.date);
      const start = practiceStartMinutes(today, timeToMinutes);
      if (!isNoShowWindow(start, clock.minutes)) continue;
      if (await alreadySent(supabase, teamId, clock.date, "no_show")) continue;

      const [{ data: members }, { data: checkIns }, { data: rsvps }, { data: absences }] = await Promise.all([
        supabase.from("team_members").select("user_id, profiles!inner(full_name, username, role)").eq("team_id", teamId),
        // "*" so this works before and after arrived_at exists
        supabase.from("attendance").select("*").eq("team_id", teamId).eq("date", clock.date),
        supabase.from("practice_attendance").select("user_id, status").in("lineup_id", today.map((l) => l.id)),
        supabase.from("planned_absences").select("user_id, start_date, end_date").eq("team_id", teamId)
          .lte("start_date", clock.date).gte("end_date", clock.date),
      ]);
      const roster = (members ?? []).map((m: any) => ({
        user_id: m.user_id,
        name: m.profiles?.full_name || m.profiles?.username || "An athlete",
        role: m.profiles?.role,
      }));
      const { noShows } = findNoShows({
        roster, lineups: today, checkIns: checkIns ?? [], rsvps: rsvps ?? [],
        excusedUserIds: excusedOn(absences ?? [], clock.date),
      });
      if (noShows.length === 0) continue;

      const coaches = await teamCoachIds(supabase, teamId, team.coach_id);
      const msg = noShowMessage(noShows, team.name ?? "Practice");
      const data = { action: "open_no_shows", team_id: teamId, date: clock.date, user_ids: noShows.map((m) => m.user_id) };
      results.push({ team_id: teamId, date: clock.date, coaches: coaches.length, no_shows: noShows.length, ...msg, sent: live });

      if (!live || coaches.length === 0) continue;
      if (!(await claimAlert(supabase, teamId, clock.date, "no_show", coaches.length))) continue;
      await sendToCoaches(coaches, { ...msg, type: "practice_no_show", data });
    } catch (e) {
      console.error("[practice-no-show-alert] team", teamId, e);
      results.push({ team_id: teamId, error: String((e as Error)?.message ?? e) });
    }
  }

  console.log(`[practice-no-show-alert] live=${live} teams=${byTeam.size} alerts=${results.length}`);
  return json(200, { live, alerts: results });
});
