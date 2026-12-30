import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { getCached, setCached, logUsage, tokensFrom, hashKey, TTL } from "../_shared/cache.ts";
import { preflight, recordApiError, recordApiSuccess, jsonError } from "../_shared/aiGuard.ts";
import { buildLineupPrompt, readLineupResponse, LINEUP_SCHEMA } from "../_shared/coach/lineupSuggestion.ts";
import { requireTeamCoach } from "../_shared/aiAccess.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const MODEL = "claude-haiku-4-5";

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  try {
    const ANTHROPIC_API_KEY = Deno.env.get("ANTHROPIC_API_KEY");
    if (!ANTHROPIC_API_KEY) throw new Error("ANTHROPIC_API_KEY not configured");

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? ""
    );

    const { team_id, boat_class, athlete_pool, locked_seats = [] } = await req.json();
    const access = await requireTeamCoach(req, supabase, team_id, corsHeaders);
    if (access instanceof Response) return access;
    if (!team_id || !boat_class || !athlete_pool) {
      return new Response(JSON.stringify({ error: "Missing required fields" }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    // Cache per athlete pool + boat class + locked seats — 1h TTL.
    // The pool is a SET of candidates (the order the client happens to send
    // them in carries no meaning), and hashKey preserves array order, so sort
    // the ids explicitly or the same pool produces a different key each time.
    // locked_seats is NOT sorted — those entries are seat assignments and
    // their ordering is part of the input.
    const athleteIds = athlete_pool.map((a: any) => a.id);
    const cacheKey = `suggest_lineup:v2:${team_id}:${boat_class}:${hashKey({ athleteIds: [...athleteIds].sort(), locked_seats })}`;
    const cached = await getCached(supabase, cacheKey);
    if (cached) {
      await logUsage(supabase, { user_id: null, function_name: "suggest-boat-lineup", model: MODEL, input_tokens: 0, output_tokens: 0, cache_hit: true });
      return new Response(JSON.stringify(cached), {
        headers: { ...corsHeaders, "Content-Type": "application/json", "X-Cache": "HIT" },
      });
    }

    // Failsafe 9: circuit breaker (after cache check).
    const blocked = await preflight(supabase, { userId: null, functionName: "suggest-boat-lineup", corsHeaders });
    if (blocked) return blocked;

    // Fetch erg scores for athletes
    const { data: ergScores } = await supabase
      .from("erg_scores")
      .select("*")
      .in("user_id", athleteIds)
      .eq("test_type", "2k")
      .order("recorded_at", { ascending: false });

    // Group by user_id, take latest
    const latestErg: Record<string, any> = {};
    for (const s of (ergScores || [])) {
      if (!latestErg[s.user_id]) latestErg[s.user_id] = s;
    }

    const athleteData = athlete_pool.map((a: any) => ({
      id: a.id,
      name: a.full_name || a.username || "Unknown",
      weight_kg: a.weight_kg || (a.weight ? a.weight / 2.205 : null),
      height_cm: a.height_cm || (a.height ? a.height * 2.54 : null),
      side_preference: a.side_preference || "both",
      position_preference: a.position_preference || "any",
      best_2k_watts: latestErg[a.id]?.watts || null,
      best_2k_seconds: latestErg[a.id]?.time_seconds || null,
    }));

    const prompt = buildLineupPrompt(boat_class, locked_seats, athleteData);

    const resp = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "x-api-key": ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01", "Content-Type": "application/json" },
      body: JSON.stringify({
        model: MODEL,
        // An 8+ is ~600 tokens of output (9 x uuid + name + one-sentence
        // rationale, plus notes). 2000 leaves room for long names and a chatty
        // rationale without cutting the JSON off.
        max_tokens: 2000,
        messages: [{ role: "user", content: prompt }],
        // Structured output: the API holds the reply to LINEUP_SCHEMA, so it is
        // always valid JSON (the old prose instruction let the model write
        // things like `"cox": ... or null`, which JSON.parse rejects).
        output_config: { format: { type: "json_schema", schema: LINEUP_SCHEMA } },
      }),
    });

    if (!resp.ok) {
      console.error("Anthropic error:", await resp.text());
      await recordApiError(supabase, "suggest-boat-lineup");
      return jsonError(corsHeaders, 503, "The AI is busy right now. Please try again in a minute.");
    }
    await recordApiSuccess(supabase, "suggest-boat-lineup");

    const result = await resp.json();
    const usage = result?.usage ?? {};
    const read = readLineupResponse(result, { boatClass: boat_class, athleteIds });
    if (!read.ok) {
      // Not cached and not a 500: the coach gets a plain "try again".
      console.error(`suggest-boat-lineup: unusable reply (${read.reason}), stop_reason=${result?.stop_reason}`);
      return jsonError(corsHeaders, 502, read.message);
    }
    const suggestion = read.suggestion;

    const tokens = tokensFrom(usage);
    await setCached(supabase, cacheKey, suggestion, TTL.HOUR, MODEL, tokens.input_tokens, tokens.output_tokens);
    await logUsage(supabase, { user_id: null, function_name: "suggest-boat-lineup", model: MODEL, ...tokens, cache_hit: false });
    return new Response(JSON.stringify(suggestion), { headers: { ...corsHeaders, "Content-Type": "application/json", "X-Cache": "MISS" } });
  } catch (e) {
    console.error(e);
    return new Response(JSON.stringify({ error: "Something went wrong on our side. Please try again." }), { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  }
});
