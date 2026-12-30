// End-to-end checks for the AI edge functions the app uses, with Supabase and
// the Anthropic API replaced by in-memory fakes. Nothing real is called.
//
//   deno test --allow-env --import-map=scripts/test/ai-harness/import_map.json scripts/test/ai-harness/
//
// For every function: who may call it, a normal answer, an answer that starts
// with a thinking block, an AI outage, a cut-off answer and a nonsense answer.
// None of them may ever return HTTP 500 to the app.
// deno-lint-ignore-file no-explicit-any
import { db, resetDb } from "./supabase.ts";

Deno.env.set("ANTHROPIC_API_KEY", "test-key");
Deno.env.set("SUPABASE_URL", "http://supabase.test");
Deno.env.set("SUPABASE_SERVICE_ROLE_KEY", "service-key");

const FN_DIR = new URL("../../../supabase/functions/", import.meta.url);

// ---------------------------------------------------------------- fake AI
type Reply = () => Response;
let replies: Reply[] = [];
let aiCalls: any[] = [];
const realFetch = globalThis.fetch;
globalThis.fetch = (async (input: any, init?: any) => {
  const url = typeof input === "string" ? input : input.url;
  if (url.startsWith("https://api.anthropic.com/")) {
    aiCalls.push(JSON.parse(init?.body ?? "{}"));
    const r = replies.shift() ?? replies[replies.length - 1];
    if (!r) throw new Error("test: no fake AI reply queued");
    return r();
  }
  if (url.startsWith("https://api.open-meteo.com") || url.includes("open-meteo")) {
    return new Response(JSON.stringify({}), { status: 200 });
  }
  return realFetch(input, init);
}) as typeof fetch;

const msg = (content: any[], stop = "end_turn") => () =>
  new Response(JSON.stringify({
    id: "msg_test", type: "message", role: "assistant", model: "x", content, stop_reason: stop,
    usage: { input_tokens: 100, output_tokens: 50 },
  }), { status: 200, headers: { "content-type": "application/json" } });
const text = (t: string, stop = "end_turn") => msg([{ type: "text", text: t }], stop);
const thinkingThen = (t: string) => msg([{ type: "thinking", thinking: "", signature: "x" }, { type: "text", text: t }]);
const outage = () => () => new Response(JSON.stringify({ type: "error", error: { type: "overloaded_error" } }), { status: 529 });
const sse = (t: string) => () => {
  const ev = (e: string, d: any) => `event: ${e}\ndata: ${JSON.stringify(d)}\n\n`;
  const body = ev("message_start", { type: "message_start", message: { usage: { input_tokens: 10 } } }) +
    ev("content_block_start", { type: "content_block_start", index: 0, content_block: { type: "text", text: "" } }) +
    ev("content_block_delta", { type: "content_block_delta", index: 0, delta: { type: "text_delta", text: t } }) +
    ev("message_delta", { type: "message_delta", delta: { stop_reason: "end_turn" }, usage: { output_tokens: 5 } }) +
    ev("message_stop", { type: "message_stop" });
  return new Response(body, { status: 200, headers: { "content-type": "text/event-stream" } });
};

// ---------------------------------------------------------------- fake data
const TEAM = "t1", COACH = "c1", ATHLETES = ["a1", "a2", "a3", "a4", "a5", "a6", "a7", "a8", "a9"];
function seed() {
  resetDb();
  db.tokens = { "coach-token": COACH, "athlete-token": "a1", "other-coach-token": "c2" };
  db.coaches = { [TEAM]: [COACH], t2: ["c2"] };
  db.tables.teams = [{ id: TEAM, name: "Test Crew", description: "", coach_id: COACH }];
  db.tables.team_members = ATHLETES.map((id) => ({
    team_id: TEAM, user_id: id,
    profile: { id, full_name: `Rower ${id}`, username: id, best_2k_seconds: 400 + ATHLETES.indexOf(id), best_6k_seconds: 1300, weight: 170, height: 72, age: 17 },
    profiles: { full_name: `Rower ${id}`, graduation_year: 2027, side_preference: "port", position_preference: "any", weight_kg: 77, height: 183 },
  }));
  db.tables.profiles = ATHLETES.map((id) => ({ id, full_name: `Rower ${id}`, best_2k_seconds: 400, weight_kg: 77 }));
  db.tables.erg_scores = ATHLETES.map((id) => ({ team_id: TEAM, user_id: id, test_type: "2k", time_seconds: 400, watts: 300, recorded_at: "2026-12-01" }));
  db.tables.attendance = [{ team_id: TEAM, user_id: "a1", date: "2026-12-20", status: "present" }];
  db.tables.boat_lineups = [{ team_id: TEAM, name: "Varsity 8", boat_class: "8+", published_at: "2026-12-20T10:00:00Z", practice_date: "2026-12-20", seats: [{ seat_number: 1, user_id: "a1" }] }];
  db.tables.seat_races = [{ team_id: TEAM, race_date: "2026-12-18", athlete1_id: "a1", athlete2_id: "a2", winner_id: "a1" }];
  db.tables.onwater_results = [{ team_id: TEAM, result_date: "2026-12-19", piece_type: "2k", boat_class: "8+", distance_meters: 2000, avg_split_seconds: 100 }];
  db.tables.wellness_checkins = [{ team_id: TEAM, user_id: "a1", checkin_date: new Date().toISOString().slice(0, 10), energy: 7, soreness: 3, sleep_hours: 8 }];
  db.tables.team_seasons = [{ id: "s1", team_id: TEAM, name: "Winter", start_date: "2026-09-01", end_date: "2026-12-31" }];
  replies = []; aiCalls = [];
}

// ---------------------------------------------------------------- handlers
const handlers: Record<string, (req: Request) => Promise<Response>> = {};
async function load(name: string) {
  const before = ((globalThis as any).__handlers ?? []).length;
  await import(new URL(`${name}/index.ts`, FN_DIR).href);
  handlers[name] = (globalThis as any).__handlers[before];
  if (!handlers[name]) throw new Error(`no handler registered by ${name}`);
}
function call(name: string, body: unknown, token?: string) {
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (token) headers.Authorization = `Bearer ${token}`;
  return handlers[name](new Request(`http://fn.test/${name}`, { method: "POST", headers, body: JSON.stringify(body) }));
}
async function json(res: Response) { try { return await res.json(); } catch { return null; } }
function assert(cond: unknown, m: string): asserts cond { if (!cond) throw new Error(m); }

// ---------------------------------------------------------------- cases
const lineup = JSON.stringify({
  seats: [1, 2, 3, 4, 5, 6, 7, 8].map((n) => ({ seat_number: n, user_id: ATHLETES[n - 1], name: `Rower ${ATHLETES[n - 1]}`, rationale: "Strong.", confidence: 0.8 })),
  cox: { user_id: "a9", name: "Rower a9", rationale: "Calm." },
  balance_score: 80, balance_notes: "Even.", overall_rationale: "Good.", fatigue_flags: [], overall_confidence: 0.7,
});
const weekPlan = (from: number, to: number) => JSON.stringify({
  total_weeks: to - from + 1,
  plan: Array.from({ length: to - from + 1 }, (_, i) => ({
    week: from + i, phase: "Base",
    days: ["Monday", "Tuesday"].map((d) => ({ day_name: d, required: { session_type: "erg", zone: "UT2", title: "Steady", description: "60 min", targetSplit: "2:05", rate: "20", warmup: "10 min", cooldown: "5 min", restPeriods: "none" }, optional: null })),
  })),
});

type Case = {
  fn: string; body: any; good: string | (() => Response); who: "coach" | "self" | "signed-in";
  ok: (data: any) => void; selfToken?: string;
};
const cases: Case[] = [
  { fn: "suggest-boat-lineup", who: "coach", body: { team_id: TEAM, boat_class: "8+", athlete_pool: ATHLETES.map((id) => ({ id, full_name: `Rower ${id}`, is_coxswain: id === "a9" })), locked_seats: [] }, good: lineup,
    ok: (d) => assert(Array.isArray(d.seats) && d.seats.length === 8 && d.cox, "lineup seats/cox missing") },
  { fn: "optimize-race-lineup", who: "coach", body: { team_id: TEAM, boat_class: "8+", athlete_ids: ATHLETES, locked_seats: [], race_name: "Head", race_date: "2027-03-01", factor_weights: { erg: 0.4, onwater: 0.3, seat_race: 0.3 } }, good: lineup,
    ok: (d) => assert(Array.isArray(d.seats) && d.seats.length === 8, "race lineup seats missing") },
  { fn: "analyze-seat-race", who: "signed-in", body: { pieces: [{ lineup_a: ["a1"], lineup_b: ["a2"], time_a: 400, time_b: 402 }], boat_class: "2-", athletes: [{ id: "a1", name: "A" }, { id: "a2", name: "B" }] },
    good: JSON.stringify({ rankings: [{ rank: 1, user_id: "a1", name: "A", score: 0.9, rationale: "Won." }, { rank: 2, user_id: "a2", name: "B", score: 0.4, rationale: "Lost." }], overall_confidence: 0.6, confidence_notes: "Small margin.", more_racing_needed: true, suggested_pairs: [["a1", "a2"]], method_notes: "Margins." }),
    ok: (d) => assert(Array.isArray(d.rankings) && d.rankings.length === 2, "rankings missing") },
  { fn: "analyze-recruiting-gaps", who: "coach", body: { team_id: TEAM },
    good: JSON.stringify({ gaps: [{ position: "cox", side: "either", urgency: "immediate", reason: "One cox.", target_2k_watts: 0 }], roster_health_score: 70, graduation_risk: "Two seniors.", recommendations: ["Recruit a cox"], priority_recruit_profile: "A cox." }),
    ok: (d) => assert(Array.isArray(d.gaps) && typeof d.roster_health_score === "number", "gaps missing") },
  { fn: "analyze-performance", who: "coach", body: { team_id: TEAM, is_team_analysis: true },
    good: "## Team Trajectory\nUp.\n\n**TOP AND BOTTOM PERFORMERS**\nA and B.\n\nTraining load recommendations:\nMore UT2.\n\n**ATTENDANCE PATTERNS**\nGood.\n\n**LINEUP RECOMMENDATIONS**\nKeep.\n\n**RED FLAGS**\nNone.",
    ok: (d) => { assert(d.sections, "sections missing"); for (const k of ["TEAM TRAJECTORY", "TRAINING LOAD RECOMMENDATIONS", "RED FLAGS"]) assert(d.sections[k], `section ${k} empty`); } },
  { fn: "analyze-workouts", who: "signed-in", body: { sessions: [{ date: "2026-12-20", boatName: "Team", attendance: 8, totalRoster: 9 }], assignmentTitle: "2k test", pieces: [{ distance: 2000 }], completedCount: 8, totalCount: 9 },
    good: "**TEAM SUMMARY**\nSolid.\n**STANDOUT PERFORMANCES**\nA.\n**AREAS OF CONCERN**\nB.\n**PACING PATTERNS**\nEven.\n**RECOMMENDATIONS**\nRest.",
    ok: (d) => assert(d.sections && d.sections["TEAM SUMMARY"] && d.sections["RECOMMENDATIONS"], "workout sections missing") },
  { fn: "parse-workout-image", who: "self", selfToken: "athlete-token", body: { user_id: "a1", image_base64: "data:image/png;base64,iVBORw0KGgo=" },
    good: 'Here it is:\n[{"day":"Monday","workout":"2x20 min UT2"}]',
    ok: (d) => assert(Array.isArray(d.plan) && d.plan.length === 1, "image plan missing") },
  { fn: "import-team-plan", who: "coach", body: { team_id: TEAM, coach_id: COACH, file_content: "Week,Day,Workout\n1,Mon,2k", file_name: "plan.csv", title: "Winter" },
    good: weekPlan(1, 2),
    ok: (d) => assert(typeof d.athletes_updated === "number" && d.total_weeks === 2, "import result missing") },
  { fn: "generate-team-plan", who: "coach", body: { team_id: TEAM, coach_id: COACH, weeks: 4, intensity: "moderate", goal: "Spring racing", goal_date: null, use_custom_philosophy: false },
    good: weekPlan(1, 4),
    ok: (d) => assert(!d.error, `team plan error: ${d?.error}`) },
];

for (const c of ["suggest-boat-lineup", "optimize-race-lineup", "analyze-seat-race", "analyze-recruiting-gaps", "analyze-performance",
  "analyze-workouts", "parse-workout-image", "import-team-plan", "generate-team-plan", "chat-coach-team", "generate-season-report"]) {
  await load(c);
}

const goodToken = (c: Case) => c.who === "self" ? c.selfToken! : "coach-token";
const asReply = (g: Case["good"]) => typeof g === "string" ? text(g) : g;

for (const c of cases) {
  Deno.test(`${c.fn}: refuses a caller who isn't signed in`, async () => {
    seed(); replies = [asReply(c.good)];
    const res = await call(c.fn, c.body);
    assert(res.status === 401, `expected 401, got ${res.status}`);
    assert(aiCalls.length === 0, "AI was called for a signed-out caller");
  });
  if (c.who !== "signed-in") {
    Deno.test(`${c.fn}: refuses someone who isn't the team's coach (or the user)`, async () => {
      seed(); replies = [asReply(c.good)];
      const res = await call(c.fn, c.body, c.who === "self" ? "coach-token" : "other-coach-token");
      assert(res.status === 403, `expected 403, got ${res.status}`);
      assert(aiCalls.length === 0, "AI was called for a stranger");
    });
  }
  Deno.test(`${c.fn}: normal answer works`, async () => {
    seed(); replies = [asReply(c.good)];
    const res = await call(c.fn, c.body, goodToken(c));
    const d = await json(res);
    assert(res.status === 200, `expected 200, got ${res.status}: ${JSON.stringify(d)}`);
    c.ok(d);
  });
  Deno.test(`${c.fn}: answer after a thinking block works`, async () => {
    seed(); replies = [thinkingThen(typeof c.good === "string" ? c.good : "")];
    const res = await call(c.fn, c.body, goodToken(c));
    const d = await json(res);
    assert(res.status === 200, `expected 200, got ${res.status}: ${JSON.stringify(d)}`);
    c.ok(d);
  });
  Deno.test(`${c.fn}: AI outage gives a plain message, not a 500`, async () => {
    seed(); replies = [outage(), outage(), outage(), outage()];
    const res = await call(c.fn, c.body, goodToken(c));
    const d = await json(res);
    assert(res.status !== 500 && res.status !== 200, `expected a non-500 error, got ${res.status}: ${JSON.stringify(d)}`);
    assert(typeof d?.error === "string" && !/anthropic|syntaxerror|json/i.test(d.error), `unfriendly error: ${d?.error}`);
  });
  Deno.test(`${c.fn}: cut-off answer never gives a 500`, async () => {
    seed();
    const g = typeof c.good === "string" ? c.good : "";
    replies = [text(g.slice(0, Math.max(5, Math.floor(g.length / 2))), "max_tokens"), text(g.slice(0, 10), "max_tokens"), text(g.slice(0, 10), "max_tokens")];
    const res = await call(c.fn, c.body, goodToken(c));
    const d = await json(res);
    assert(res.status !== 500, `got 500: ${JSON.stringify(d)}`);
    if (res.status >= 400) assert(!/syntaxerror|unexpected|position \d/i.test(d?.error ?? ""), `raw parser error shown: ${d?.error}`);
  });
  Deno.test(`${c.fn}: nonsense answer never gives a 500`, async () => {
    seed(); replies = [text("Sorry, I can't help with that."), text("Sorry."), text("Sorry.")];
    const res = await call(c.fn, c.body, goodToken(c));
    const d = await json(res);
    assert(res.status !== 500, `got 500: ${JSON.stringify(d)}`);
    if (res.status >= 400) assert(!/syntaxerror|unexpected|position \d/i.test(d?.error ?? ""), `raw parser error shown: ${d?.error}`);
  });
}

// ------------------------------------------------------- coach AI chat
const chatBody = (messages: any[]) => ({ coach_id: COACH, team_id: TEAM, messages });
Deno.test("chat-coach-team: refuses signed-out callers and strangers", async () => {
  seed(); replies = [sse("hi")];
  assert((await call("chat-coach-team", chatBody([{ role: "user", content: "hi" }]))).status === 401, "signed out not 401");
  assert((await call("chat-coach-team", chatBody([{ role: "user", content: "hi" }]), "other-coach-token")).status === 403, "stranger not 403");
  assert(aiCalls.length === 0, "AI called");
});
Deno.test("chat-coach-team: streams an answer and uses the team's real data", async () => {
  seed(); replies = [sse("Put Rower a1 at stroke.")];
  const res = await call("chat-coach-team", chatBody([{ role: "user", content: "Who should stroke?" }]), "coach-token");
  assert(res.status === 200, `got ${res.status}`);
  const body = await res.text();
  assert(body.includes("Put Rower a1 at stroke."), "answer not streamed");
  const system = aiCalls[0].system[0].text as string;
  assert(system.includes("Rower a1"), "roster missing from AI context");
  assert(system.includes("Varsity 8"), "published lineups missing from AI context");
  assert(system.includes("winner: Rower a1"), "seat races missing from AI context");
  assert(system.includes("attendance 100%"), "attendance missing from AI context");
  assert(system.includes("energy 7/10"), "wellness missing from AI context");
  assert(system.includes("1:40.0"), "on-water results missing from AI context");
});
Deno.test("chat-coach-team: a bad saved message can't break the conversation", async () => {
  seed(); replies = [sse("ok")];
  const res = await call("chat-coach-team", chatBody([
    { role: "assistant", content: "Hi coach" },
    { role: "user", content: "first" },
    { role: "assistant", content: "" },
    { role: "user", content: "second" },
    { role: "assistant", content: "answer" },
    { role: "user", content: "third" },
  ]), "coach-token");
  assert(res.status === 200, `got ${res.status}`);
  const sent = aiCalls[0].messages as { role: string; content: string }[];
  assert(sent[0].role === "user" && sent[sent.length - 1].role === "user", "history must start and end with the coach");
  for (let i = 1; i < sent.length; i++) assert(sent[i].role !== sent[i - 1].role, "two turns in a row from one role");
  assert(sent.every((m) => m.content.trim()), "empty message sent to the AI");
});
Deno.test("chat-coach-team: AI outage gives a plain message", async () => {
  seed(); replies = [outage()];
  const res = await call("chat-coach-team", chatBody([{ role: "user", content: "hi" }]), "coach-token");
  const d = await json(res);
  assert(res.status === 503 && /busy/i.test(d?.error ?? ""), `got ${res.status} ${JSON.stringify(d)}`);
});

// ------------------------------------------------------- season report (not AI)
Deno.test("generate-season-report: only the team's coaches", async () => {
  seed();
  assert((await call("generate-season-report", { team_id: TEAM, season_id: "s1" })).status === 401, "signed out not 401");
  assert((await call("generate-season-report", { team_id: TEAM, season_id: "s1" }, "other-coach-token")).status === 403, "stranger not 403");
});

// ------------------------------------------------------- athlete training plan (streamed)
const sseAi = (t: string) => () => {
  const ev = (e: string, d: any) => `event: ${e}\ndata: ${JSON.stringify(d)}\n\n`;
  const parts = [t.slice(0, Math.floor(t.length / 2)), t.slice(Math.floor(t.length / 2))];
  const body = ev("message_start", { type: "message_start", message: { usage: { input_tokens: 10 } } }) +
    parts.map((p) => ev("content_block_delta", { type: "content_block_delta", index: 0, delta: { type: "text_delta", text: p } })).join("") +
    ev("message_delta", { type: "message_delta", delta: { stop_reason: "end_turn" }, usage: { output_tokens: 5 } }) +
    ev("message_stop", { type: "message_stop" });
  return new Response(body, { status: 200, headers: { "content-type": "text/event-stream" } });
};
const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const athleteWeeks = (n: number) => JSON.stringify(Array.from({ length: n }, (_, i) => ({
  week: i + 1, phase: "Base", focus: "Aerobic base",
  days: DAYS.map((d) => ({ day: d, required: { title: "Steady state", zone: "UT2", session_type: "erg", description: "60 min steady" } })),
})));
await load("generate-workout");
async function planEvents(res: Response) {
  const t = await res.text();
  return [...t.matchAll(/event: (\w+)\ndata: (.*)\n/g)].map((m) => ({ event: m[1], data: JSON.parse(m[2]) }));
}
Deno.test("generate-workout: athlete plan streams a finished plan", async () => {
  seed(); db.tables.profiles.push({ id: "a1", full_name: "Rower a1", experience_level: "intermediate", user_type: "rower" });
  replies = [sseAi(athleteWeeks(4))];
  const res = await call("generate-workout", { user_id: "a1", preferences: { months: 1, training_goal: "2k", intensity: "moderate" } }, "athlete-token");
  const evs = await planEvents(res);
  const done = evs.find((e) => e.event === "done");
  const err = evs.find((e) => e.event === "error");
  assert(done && !err, `no plan: ${JSON.stringify(err?.data)}`);
  assert(Array.isArray(done.data.plan) && done.data.plan.length === 4, "plan weeks missing");
});
for (const [label, reply] of [["AI outage", outage()], ["nonsense answer", sseAi("Sorry, I can't.")], ["cut-off answer", sseAi(athleteWeeks(4).slice(0, 200))]] as const) {
  Deno.test(`generate-workout: ${label} gives a plain message`, async () => {
    seed(); db.tables.profiles.push({ id: "a1", full_name: "Rower a1", experience_level: "intermediate", user_type: "rower" });
    replies = [reply as Reply];
    const res = await call("generate-workout", { user_id: "a1", preferences: { months: 1 } }, "athlete-token");
    const evs = await planEvents(res);
    const err = evs.find((e) => e.event === "error");
    assert(err, "expected an error event");
    assert(!/syntax|json|chunk|block\(s\)|incomplete \(/i.test(err.data.error), `unfriendly: ${err.data.error}`);
  });
}
