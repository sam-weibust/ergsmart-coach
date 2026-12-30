import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { getCached, setCached, logUsage, tokensFrom, hashKey, TTL } from "../_shared/cache.ts";
import { preflight, recordApiError, recordApiSuccess, jsonError } from "../_shared/aiGuard.ts";
import { requireTeamCoach, readJsonReply } from "../_shared/aiAccess.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

// Structured output: the API only returns JSON matching this, so a reply can't
// come back as prose or half-written JSON.
const REPLY_SCHEMA = {"type": "object", "properties": {"gaps": {"type": "array", "items": {"type": "object", "properties": {"position": {"type": "string", "enum": ["stroke", "bow", "cox", "mid"]}, "side": {"type": "string", "enum": ["port", "starboard", "either"]}, "urgency": {"type": "string", "enum": ["immediate", "2_years", "long_term"]}, "reason": {"type": "string"}, "target_2k_watts": {"type": "number"}}, "required": ["position", "side", "urgency", "reason", "target_2k_watts"], "additionalProperties": false}}, "roster_health_score": {"type": "integer"}, "graduation_risk": {"type": "string"}, "recommendations": {"type": "array", "items": {"type": "string"}}, "priority_recruit_profile": {"type": "string"}}, "required": ["gaps", "roster_health_score", "graduation_risk", "recommendations", "priority_recruit_profile"], "additionalProperties": false};

const MODEL = "claude-sonnet-5";

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  try {
    const ANTHROPIC_API_KEY = Deno.env.get("ANTHROPIC_API_KEY");
    if (!ANTHROPIC_API_KEY) throw new Error("ANTHROPIC_API_KEY not configured");

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? ""
    );

    const { team_id } = await req.json();
    const access = await requireTeamCoach(req, supabase, team_id, corsHeaders);
    if (access instanceof Response) return access;

    if (!team_id) return jsonError(corsHeaders, 400, "Missing team_id");

    // Failsafe 2: cache before the API call.
    const cacheKey = `analyze-recruiting-gaps_${hashKey(team_id)}`;
    const cached = await getCached(supabase, cacheKey);
    if (cached) {
      await logUsage(supabase, { user_id: null, function_name: "analyze-recruiting-gaps", model: MODEL, input_tokens: 0, output_tokens: 0, cache_hit: true });
      return new Response(JSON.stringify(cached), { headers: { ...corsHeaders, "Content-Type": "application/json", "X-Cache": "HIT" } });
    }

    // Failsafe 9: circuit breaker (after cache check).
    const blocked = await preflight(supabase, { userId: null, functionName: "analyze-recruiting-gaps", corsHeaders });
    if (blocked) return blocked;

    const { data: members } = await supabase
      .from("team_members")
      .select("user_id, profiles(full_name, graduation_year, side_preference, position_preference, weight_kg, height)")
      .eq("team_id", team_id);

    const { data: ergScores } = await supabase
      .from("erg_scores")
      .select("user_id, test_type, watts, time_seconds, recorded_at")
      .eq("team_id", team_id)
      .order("recorded_at", { ascending: false });

    const currentYear = new Date().getFullYear();

    const prompt = `Expert rowing recruiting coordinator.

Current year: ${currentYear}
Team members with profiles: ${JSON.stringify(members || [])}
Recent erg scores: ${JSON.stringify(ergScores?.slice(0, 50) || [])}

Assess the roster for recruiting gaps across:
- Graduation year distribution (1/2/3/4 years out)
- Port/starboard balance (side_preference)
- Erg score distribution (speed depth)
- Weight distribution (lightweight vs heavyweight)
- Coxswain pipeline

Respond with ONLY valid JSON:
{
  "gaps": [
    {"position": "stroke|bow|cox|mid", "side": "port|starboard|either", "urgency": "immediate|2_years|long_term", "reason": "...", "target_2k_watts": 200}
  ],
  "roster_health_score": 0-100,
  "graduation_risk": "Describe who graduates when and the impact",
  "recommendations": ["rec 1", "rec 2", "rec 3"],
  "priority_recruit_profile": "Describe the ideal next recruit in 2-3 sentences"
}`;

    const resp = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "x-api-key": ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01", "Content-Type": "application/json" },
      body: JSON.stringify({
        model: MODEL,
        // 1000, not 500: the JSON carries a `gaps` array (up to ~6 entries),
        // a graduation_risk paragraph, 3 recommendations and a recruit profile —
        // ~650 output tokens worst case. 500 truncates and JSON.parse throws.
        max_tokens: 1000,
        // Disable adaptive thinking (Sonnet 5 default) — it consumed the token
        // budget and left an empty {} result.
        thinking: { type: "disabled" },
        output_config: { format: { type: "json_schema", schema: REPLY_SCHEMA } },
        messages: [{ role: "user", content: prompt }],
      }),
    });

    if (!resp.ok) {
      console.error("Anthropic error:", await resp.text());
      await recordApiError(supabase, "analyze-recruiting-gaps");
      return jsonError(corsHeaders, 503, "The AI is busy right now. Please try again in a minute.");
    }
    await recordApiSuccess(supabase, "analyze-recruiting-gaps");

    const result = await resp.json();
    const usage = tokensFrom(result?.usage);
    const read = readJsonReply(result);
    if (!read.ok) {
      console.error(`analyze-recruiting-gaps: unusable reply (${read.reason}), stop_reason=${result?.stop_reason}`);
      return jsonError(corsHeaders, 502, read.message);
    }
    const analysis = read.value;

    await setCached(supabase, cacheKey, analysis, TTL.HOUR, MODEL, usage.input_tokens, usage.output_tokens);
    await logUsage(supabase, { user_id: null, function_name: "analyze-recruiting-gaps", model: MODEL, ...usage, cache_hit: false });

    return new Response(JSON.stringify(analysis), { headers: { ...corsHeaders, "Content-Type": "application/json", "X-Cache": "MISS" } });
  } catch (e) {
    console.error(e);
    return new Response(JSON.stringify({ error: "Something went wrong on our side. Please try again." }), { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  }
});
