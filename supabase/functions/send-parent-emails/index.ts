import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { recordApiError, recordApiSuccess } from "../_shared/aiGuard.ts";
import { getCached, setCached, logUsage, tokensFrom, hashKey, TTL } from "../_shared/cache.ts";
import { escapeHtml, getCaller, hmacHex, isCronCall } from "../_shared/callerAuth.ts";
import { addDays, localClock, DEFAULT_TEAM_TIME_ZONE } from "../_shared/coach/time.ts";
import { SEND_DAYS, isSendTime, weekAround, weekPracticeCount, practiceLabel } from "../_shared/coach/parentEmail.ts";
import { covers } from "../_shared/coach/absences.ts";

const MODEL = "claude-haiku-4-5";
const FN = "send-parent-emails";

const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY") ?? "";
const FROM_EMAIL = Deno.env.get("RESEND_FROM_EMAIL") ?? "CrewSync <noreply@crewsync.app>";
const APP_URL = "https://crewsync.app";
const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const supabase = createClient(SUPABASE_URL, SERVICE_KEY);

function formatSplit(seconds: number | null): string {
  if (!seconds) return "N/A";
  const m = Math.floor(seconds / 60);
  const s = Math.round(seconds % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}

/** The team's local date, weekday name and hour. */
function teamNow(timeZone: string | null | undefined): { date: string; weekday: string; hour: number } {
  const c = localClock(new Date(), timeZone || DEFAULT_TEAM_TIME_ZONE);
  return { date: c.date, weekday: SEND_DAYS[c.weekday], hour: Math.floor(c.minutes / 60) };
}

function unsubscribeMessage(contactId: string): string {
  return `parent-unsub:${contactId}`;
}

/**
 * CACHING SCOPE — read before widening this.
 *
 * The email itself is NOT cached and never should be. Each send is addressed to
 * one parent and interpolates that family's athlete name, that athlete's coach
 * note, and a per-recipient unsubscribe token derived from their email address.
 * Caching at the email or per-send level would risk delivering one family's copy
 * to another, and would suppress sends the caller asked for. There is also
 * nothing to gain: `buildEmailHtml` is local string work with no API call.
 *
 * What IS cached is the one genuinely reusable sub-part: the Anthropic-generated
 * summary paragraph. It is a pure function of four values (athlete name and the
 * three week statistics) plus the week it covers, and every one of those is in
 * the cache key — so a hit can only ever return the text that this exact input
 * would have produced. Two athletes cannot collide unless their name AND all
 * three stats AND the week are identical, in which case the generated paragraph
 * would be identical anyway.
 *
 * The payoff is real: this runs as a weekly batch over every athlete on every
 * opted-in team, and a re-run after a partial Resend failure (or a manual
 * re-trigger for the same week) currently re-pays for every summary.
 */
async function generateAISummary(
  athleteId: string,
  athleteName: string,
  weekStart: string,
  weekMeters: number,
  practices: number,
  seasonAvgMeters: number,
): Promise<string> {
  const ANTHROPIC_API_KEY = Deno.env.get("ANTHROPIC_API_KEY");
  if (!ANTHROPIC_API_KEY) return "";

  const roundedSeasonAvg = Math.round(seasonAvgMeters);

  // Every input that shapes the paragraph is in the key. week_start is the date
  // component: the summary is explicitly "this week", so it must not be reused
  // across weeks even if the statistics happen to repeat.
  const cacheKey = `send-parent-emails_${hashKey({
    athlete_id: athleteId,
    athlete_name: athleteName,
    week_start: weekStart,
    week_meters: weekMeters,
    practices,
    season_avg_meters: roundedSeasonAvg,
  })}`;

  const cached = await getCached(supabase, cacheKey) as { summary?: string } | null;
  if (cached && typeof cached.summary === "string") {
    await logUsage(supabase, {
      user_id: athleteId,
      function_name: FN,
      model: MODEL,
      input_tokens: 0,
      output_tokens: 0,
      cache_creation_input_tokens: 0,
      cache_read_input_tokens: 0,
      cache_hit: true,
    });
    return cached.summary;
  }

  try {
    const prompt = `Write one encouraging paragraph (2-3 sentences, under 60 words, no markdown) summarizing an athlete's week for their parent. Be positive and specific.
Athlete: ${athleteName}
This week: ${weekMeters.toLocaleString()}m logged, ${practices} practices attended
Season average per week: ${roundedSeasonAvg.toLocaleString()}m`;
    const resp = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "x-api-key": ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01", "Content-Type": "application/json" },
      body: JSON.stringify({
        model: MODEL,
        // 150, not 500: the required output is capped at 60 words (~90 tokens).
        max_tokens: 150,
        messages: [{ role: "user", content: prompt }],
      }),
    });
    if (!resp.ok) {
      console.error("Anthropic error:", resp.status, await resp.text());
      await recordApiError(supabase, FN);
      return "";
    }
    await recordApiSuccess(supabase, FN);
    const data = await resp.json();
    const tok = tokensFrom(data?.usage);
    await logUsage(supabase, {
      user_id: athleteId,
      function_name: FN,
      model: MODEL,
      input_tokens: tok.input_tokens,
      output_tokens: tok.output_tokens,
      cache_creation_input_tokens: tok.cache_creation_input_tokens,
      cache_read_input_tokens: tok.cache_read_input_tokens,
      cache_hit: false,
    });

    const summary = data.content?.[0]?.text || "";
    // A week: the entry is scoped to one week_start and is dead after it.
    // Never cache an empty summary — that would pin the failure for a week.
    if (summary) {
      await setCached(supabase, cacheKey, { summary }, TTL.WEEK, MODEL, tok.input_tokens, tok.output_tokens);
    }
    return summary;
  } catch {
    await recordApiError(supabase, FN);
    return "";
  }
}

function buildEmailHtml(raw: {
  athleteName: string;
  parentName: string;
  teamName: string;
  teamColor: string;
  weekMeters: number;
  practicesLabel: string;
  workoutsCompleted: number;
  coachNote: string;
  teamNote: string;
  aiSummary: string;
  unsubscribeUrl: string;
}): string {
  // Everything here can come from people (names, notes, AI text), so escape it.
  const params = {
    ...raw,
    athleteName: escapeHtml(raw.athleteName),
    parentName: escapeHtml(raw.parentName),
    teamName: escapeHtml(raw.teamName),
    coachNote: escapeHtml(raw.coachNote),
    teamNote: escapeHtml(raw.teamNote),
    aiSummary: escapeHtml(raw.aiSummary),
  };
  const c = /^#[0-9a-fA-F]{6}$/.test(raw.teamColor) ? raw.teamColor : "#0a1628";

  const noteHtml = params.coachNote ? `
    <tr><td style="padding:0 32px 20px;">
      <div style="background:#f0f4f8;border-left:3px solid ${c};border-radius:0 8px 8px 0;padding:14px 16px;">
        <p style="margin:0 0 4px;font-size:12px;font-weight:600;color:#718096;text-transform:uppercase;letter-spacing:0.05em;">Note from Coach</p>
        <p style="margin:0;color:#2d3748;font-size:14px;line-height:1.6;">${params.coachNote}</p>
      </div>
    </td></tr>` : "";

  const teamNoteHtml = params.teamNote ? `
    <tr><td style="padding:0 32px 20px;">
      <div style="background:#ebf8ff;border-left:3px solid #3182ce;border-radius:0 8px 8px 0;padding:14px 16px;">
        <p style="margin:0 0 4px;font-size:12px;font-weight:600;color:#2b6cb0;text-transform:uppercase;letter-spacing:0.05em;">Team Update</p>
        <p style="margin:0;color:#2c5282;font-size:14px;line-height:1.6;">${params.teamNote}</p>
      </div>
    </td></tr>` : "";

  const stat = (value: string, label: string) => `
              <td style="background:#f7fafc;border-radius:8px;padding:16px;text-align:center;width:33%;">
                <p style="margin:0;font-size:22px;font-weight:700;color:${c};">${value}</p>
                <p style="margin:4px 0 0;font-size:11px;color:#718096;text-transform:uppercase;letter-spacing:0.05em;">${label}</p>
              </td>`;

  return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#f8f9fb;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#f8f9fb;padding:32px 16px;">
    <tr><td align="center">
      <table width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;background:#fff;border-radius:12px;overflow:hidden;box-shadow:0 2px 12px rgba(0,0,0,0.08);">
        <tr><td style="background:${c};padding:28px 32px;text-align:center;">
          <h1 style="margin:0;color:#fff;font-size:22px;font-weight:700;">${params.teamName}</h1>
          <p style="margin:6px 0 0;color:rgba(255,255,255,0.7);font-size:13px;">Weekly Training Update · CrewSync</p>
        </td></tr>
        <tr><td style="padding:28px 32px 8px;">
          <p style="margin:0;color:#4a5568;font-size:15px;line-height:1.7;">Hi ${params.parentName},</p>
          <p style="margin:12px 0 0;color:#4a5568;font-size:15px;line-height:1.7;">Here's ${params.athleteName}'s training summary for this week.</p>
        </td></tr>
        <tr><td style="padding:20px 32px;">
          <table width="100%" cellpadding="0" cellspacing="0">
            <tr>
              ${stat(`${(params.weekMeters / 1000).toFixed(1)}k`, "Erg Meters")}
              <td style="width:8px;"></td>
              ${stat(params.practicesLabel, "Practices")}
              <td style="width:8px;"></td>
              ${stat(String(params.workoutsCompleted), "Assigned Pieces")}
            </tr>
          </table>
        </td></tr>
        ${params.aiSummary ? `<tr><td style="padding:0 32px 20px;"><p style="margin:0;color:#4a5568;font-size:14px;line-height:1.8;font-style:italic;">${params.aiSummary}</p></td></tr>` : ""}
        ${teamNoteHtml}
        ${noteHtml}
        <tr><td style="background:${c};padding:20px 32px;text-align:center;">
          <p style="margin:0;color:rgba(255,255,255,0.5);font-size:11px;">
            © 2026 CrewSync · <a href="${APP_URL}" style="color:rgba(255,255,255,0.7);text-decoration:none;">crewsync.app</a>
            · <a href="${params.unsubscribeUrl}" style="color:rgba(255,255,255,0.5);text-decoration:none;">Unsubscribe</a>
          </p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;
}

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-cron-secret",
};

const json = (payload: unknown, status = 200) =>
  new Response(JSON.stringify(payload), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

const page = (title: string, body: string, status = 200) =>
  new Response(
    `<html><body style="font-family:-apple-system,sans-serif;max-width:480px;margin:60px auto;text-align:center;color:#0a1628;">
      <h2>${title}</h2><p style="color:#4a5568;">${body}</p></body></html>`,
    { status, headers: { "Content-Type": "text/html" } },
  );

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  const url = new URL(req.url);

  // ── Unsubscribe (signed link in every email, no sign-in needed) ──────────
  if (req.method === "GET" && url.searchParams.get("action") === "unsubscribe") {
    const contactId = url.searchParams.get("c") ?? "";
    const sig = url.searchParams.get("s") ?? "";
    const expected = await hmacHex(SERVICE_KEY, unsubscribeMessage(contactId));
    if (!contactId || sig !== expected) {
      return page("Link expired or invalid.", "This unsubscribe link is no longer valid.", 400);
    }
    await supabase.from("parent_contacts").update({ opted_in: false }).eq("id", contactId);
    return page("Unsubscribed", "You won't get weekly training updates for this athlete any more. The coach can add you back.");
  }

  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  try {
    // Who may send: the scheduled job (cron secret), server code (service
    // role), or a team's coach sending their own team's update now.
    const cron = isCronCall(req);
    const caller = cron ? null : await getCaller(req, supabase);
    if (!cron && !caller) return json({ error: "Not signed in" }, 401);

    const reqBody = await req.json().catch(() => ({})) as { team_id?: string; force?: boolean };

    let query = supabase
      .from("parent_email_settings")
      .select("team_id, team_note, send_day, send_hour")
      .eq("enabled", true);

    if (caller?.kind === "user") {
      if (!reqBody.team_id) return json({ error: "team_id required" }, 400);
      const { data: isCoach } = await supabase.rpc("is_team_coach", { _team_id: reqBody.team_id, _user_id: caller.id });
      if (!isCoach) return json({ error: "Not allowed" }, 403);
      query = query.eq("team_id", reqBody.team_id);
    } else if (reqBody.team_id) {
      query = query.eq("team_id", reqBody.team_id);
    }

    const { data: allSettings } = await query;

    const settings = (allSettings ?? []) as any[];
    if (settings.length === 0) return json({ sent: 0 });

    let totalSent = 0;
    const skipped: string[] = [];

    for (const setting of settings) {
      const { team_id, team_note } = setting;

      const { data: team } = await supabase
        .from("teams")
        .select("name, primary_color, time_zone")
        .eq("id", team_id)
        .maybeSingle();

      // The cron runs hourly; each team sends only at its own day and hour,
      // read in the team's time zone. A coach sending now skips this check.
      const now = teamNow(team?.time_zone);
      if (cron && !reqBody.force && !isSendTime(setting, now)) { skipped.push(team_id); continue; }

      const weekRange = weekAround(now.date, now.weekday);
      const weekStart = weekRange.start;
      // Count practices up to today only; later ones haven't happened.
      const through = now.date < weekRange.end ? now.date : weekRange.end;

      const { data: contacts } = await supabase
        .from("parent_contacts")
        .select("id, athlete_id, parent_name, parent_email, opted_in")
        .eq("team_id", team_id)
        .eq("opted_in", true);

      if (!contacts || contacts.length === 0) continue;

      // This week's assignments for the team, to count completed pieces.
      const { data: weekAssignments } = await supabase
        .from("erg_assignments")
        .select("id")
        .eq("team_id", team_id);
      const assignmentIds = (weekAssignments ?? []).map((a: any) => a.id);

      // Practice days this week: published lineups, or anyone on the team checking in.
      const [{ data: weekLineups }, { data: weekCheckIns }, { data: absences }] = await Promise.all([
        supabase.from("boat_lineups").select("practice_date, published_at")
          .eq("team_id", team_id).gte("practice_date", weekRange.start).lte("practice_date", through),
        supabase.from("attendance").select("user_id, date, status")
          .eq("team_id", team_id).gte("date", weekRange.start).lte("date", through),
        supabase.from("planned_absences").select("user_id, start_date, end_date")
          .eq("team_id", team_id).lte("start_date", through).gte("end_date", weekRange.start),
      ]);

      for (const contact of contacts as any[]) {
        const { id: contactId, athlete_id, parent_name, parent_email } = contact;

        const { data: profile } = await supabase
          .from("profiles")
          .select("full_name, username")
          .eq("id", athlete_id)
          .maybeSingle();

        const athleteName = profile?.full_name || profile?.username || "Your athlete";

        const { data: ergWorkouts } = await supabase
          .from("erg_workouts")
          .select("distance")
          .eq("user_id", athlete_id)
          .gte("workout_date", weekRange.start)
          .lte("workout_date", weekRange.end);
        const weekMeters = (ergWorkouts || []).reduce((sum: number, w: any) => sum + (w.distance || 0), 0);

        const athleteAbsences = (absences ?? []).filter((a: any) => a.user_id === athlete_id);
        const excusedDates = new Set<string>();
        for (let d = weekRange.start; d <= through; d = addDays(d, 1)) {
          if (athleteAbsences.some((a: any) => covers(a, d))) excusedDates.add(d);
        }
        const practices = weekPracticeCount({
          athleteId: athlete_id,
          weekStart: weekRange.start,
          through,
          lineups: weekLineups ?? [],
          checkIns: weekCheckIns ?? [],
          excusedDates,
        });

        let workoutsCompleted = 0;
        if (assignmentIds.length) {
          const { count } = await supabase
            .from("erg_assignment_results")
            .select("id", { count: "exact", head: true })
            .eq("athlete_id", athlete_id)
            .eq("status", "completed")
            .in("assignment_id", assignmentIds)
            .gte("completed_at", `${weekRange.start}T00:00:00Z`)
            .lte("completed_at", `${weekRange.end}T23:59:59Z`);
          workoutsCompleted = count ?? 0;
        }

        const { data: allErg } = await supabase
          .from("erg_workouts")
          .select("distance")
          .eq("user_id", athlete_id)
          .gte("workout_date", addDays(weekRange.start, -91));
        const seasonAvgWeekly = (allErg || []).reduce((sum: number, w: any) => sum + (w.distance || 0), 0) / 13;

        const { data: note } = await supabase
          .from("parent_email_notes")
          .select("individual_note")
          .eq("team_id", team_id)
          .eq("athlete_id", athlete_id)
          .eq("week_of", weekStart)
          .maybeSingle();

        const aiSummary = await generateAISummary(
          athlete_id, athleteName, weekStart, weekMeters, practices.attended, seasonAvgWeekly,
        );

        const sig = await hmacHex(SERVICE_KEY, unsubscribeMessage(contactId));
        const unsubscribeUrl =
          `${SUPABASE_URL}/functions/v1/send-parent-emails?action=unsubscribe&c=${encodeURIComponent(contactId)}&s=${sig}`;

        const html = buildEmailHtml({
          athleteName,
          parentName: parent_name || "there",
          teamName: team?.name || "Your Team",
          teamColor: team?.primary_color || "#0a1628",
          weekMeters,
          practicesLabel: practiceLabel(practices),
          workoutsCompleted,
          coachNote: note?.individual_note || "",
          teamNote: team_note || "",
          aiSummary,
          unsubscribeUrl,
        });

        const emailResp = await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: { "Authorization": `Bearer ${RESEND_API_KEY}`, "Content-Type": "application/json" },
          body: JSON.stringify({
            from: FROM_EMAIL,
            to: [parent_email],
            subject: `${athleteName}'s weekly training update`,
            html,
            headers: { "List-Unsubscribe": `<${unsubscribeUrl}>` },
          }),
        });

        if (emailResp.ok) totalSent++;
        else console.error("Resend error for contact", contactId, await emailResp.text());
      }
    }

    return json({ sent: totalSent, skipped: skipped.length });
  } catch (e) {
    console.error("send-parent-emails error:", e);
    return json({ error: e instanceof Error ? e.message : "Unknown error" }, 500);
  }
});
