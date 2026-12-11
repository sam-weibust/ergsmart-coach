/**
 * team-calendar-feed
 *
 * GET ?token=<64 hex>  →  text/calendar
 *
 * The subscribe link behind "Add to my calendar" on the team calendar. Phone
 * calendars fetch it with no sign-in, so the token is the only key: it is
 * random, per team, readable only by the team's members and coaches, and a
 * coach can replace it (which cuts off every old link).
 *
 * Read-only: practices from published lineups and team events that aren't
 * coaches-only, from 60 days back to a year ahead. Sends nothing.
 */
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { buildTeamCalendar, isFeedToken } from "../_shared/coach/ics.ts";

const text = (status: number, body: string) =>
  new Response(body, { status, headers: { "Content-Type": "text/plain; charset=utf-8" } });

serve(async (req) => {
  if (req.method !== "GET" && req.method !== "HEAD") return text(405, "Method not allowed");
  const token = new URL(req.url).searchParams.get("token");
  if (!isFeedToken(token)) return text(404, "Calendar not found");

  const supabase = createClient(Deno.env.get("SUPABASE_URL") ?? "", Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "");
  const { data: feed } = await supabase
    .from("team_calendar_feeds")
    .select("team_id, teams!inner(id, name, time_zone)")
    .eq("token", token)
    .maybeSingle();
  if (!feed) return text(404, "Calendar not found");

  const team = (feed as any).teams;
  const now = new Date();
  const from = new Date(now.getTime() - 60 * 86_400_000).toISOString().slice(0, 10);
  const to = new Date(now.getTime() + 365 * 86_400_000).toISOString().slice(0, 10);

  const [{ data: events }, { data: lineups }] = await Promise.all([
    supabase.from("team_events")
      .select("id, title, event_type, date, start_time, end_time, location, description, visible_to, is_recurring, recurrence_rule")
      .eq("team_id", feed.team_id)
      // Recurring events started earlier still repeat into the window.
      .or(`date.gte.${from},is_recurring.eq.true`)
      .lte("date", to),
    supabase.from("boat_lineups")
      .select("practice_date, practice_start_time, published_at, name, boat_class")
      .eq("team_id", feed.team_id)
      .not("published_at", "is", null)
      .gte("practice_date", from)
      .lte("practice_date", to),
  ]);

  const ics = buildTeamCalendar({
    teamId: feed.team_id,
    teamName: team?.name ?? "Team",
    timeZone: team?.time_zone,
    events: events ?? [],
    lineups: lineups ?? [],
    now,
    appUrl: Deno.env.get("PUBLIC_APP_URL") ?? undefined,
  });

  return new Response(req.method === "HEAD" ? null : ics, {
    status: 200,
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `inline; filename="crewsync-team.ics"`,
      "Cache-Control": "private, max-age=900",
    },
  });
});
