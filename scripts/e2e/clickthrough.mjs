// Click-through of CrewSync's new screens in a real browser, with Supabase and
// the weather forecast mocked inside the browser. Nothing here talks to the
// real Supabase project, sends a notification or sends an email: every request
// to Supabase is answered from the sample data below, and every database
// function call is recorded so the test can check what the screen sent.
// Usage: node scripts/e2e/clickthrough.mjs <baseUrl> <outDir>
// Runs in CI (.github/workflows/e2e.yml). Exit code 1 if any check fails.
import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";

const [, , BASE = "http://localhost:4173", OUT = "e2e-out"] = process.argv;
fs.mkdirSync(OUT, { recursive: true });

const REF = "clmesnkdwohtvduzdgex";
const SB = `https://${REF}.supabase.co`;
const TZ = "America/New_York";
const TEAM = "11111111-1111-4111-8111-111111111111";
const COACH = "22222222-2222-4222-8222-222222222222";
const ATHLETE = "33333333-3333-4333-8333-333333333333";
const PARENT = "55555555-5555-4555-8555-555555555555";
const now = new Date();
const ymd = (d) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(d);
const TODAY = ymd(now);
const day = (n) => ymd(new Date(now.getTime() + n * 86400000));
const iso = (n) => new Date(now.getTime() + n * 86400000).toISOString();

const names = ["Jordan Ellis", "Maya Chen", "Sam Ortiz", "Riley Brooks", "Noah Patel", "Ava Kim", "Liam Walsh", "Zoe Grant", "Eli Fischer"];
const ids = names.map((_, i) => `4444444${i}-4444-4444-8444-44444444444${i}`);
ids[0] = ATHLETE;
const profile = (id, full_name, extra = {}) => ({
  id, full_name, username: full_name.toLowerCase().replace(/ /g, ""), email: `${full_name.split(" ")[0].toLowerCase()}@example.com`,
  user_type: "rower", role: "rower", avatar_url: null, onboarding_completed: true, last_active_at: iso(0), is_coxswain: false,
  best_2k_seconds: 400, weight: 75, height: 183, grad_year: 2027, school: "Harbor City High",
  // a finished profile, so the "complete your profile" dialog stays closed
  experience_level: "intermediate", goals: "Faster 2k", ...extra,
});

function fixtures() {
  const PROFILES = [
    profile(COACH, "Dana Reyes", { user_type: "coach", role: "coach" }),
    profile(PARENT, "Chris Ellis", { user_type: "parent", role: "parent" }),
    ...names.map((n, i) => profile(ids[i], n)),
  ];
  const P = (id) => PROFILES.find((p) => p.id === id) ?? null;
  const MEMBERS = ids.map((id, i) => ({ id: `m${i}`, team_id: TEAM, user_id: id, role: "athlete", side: i % 2 ? "port" : "starboard", joined_at: iso(-100), profiles: P(id), profile: P(id) }));
  // Athletes 1-8 in the Varsity 8+ (Jordan, the test athlete, in 8 seat); Eli is free to sub.
  const seats = ids.slice(0, 8).map((id, i) => ({ seat_number: 8 - i, user_id: id, name: names[i] }));
  return {
    profiles: PROFILES,
    user_tour_progress: [COACH, PARENT, ...ids].map((id) => ({ user_id: id, completed: true, skipped: false, started_at: iso(-30) })),
    teams: [{ id: TEAM, name: "Harbor City Rowing", coach_id: COACH, join_code: "HARBOR", primary_color: "#0B2545", logo_url: null, created_at: iso(-200), slug: "harbor-city", team_members: MEMBERS }],
    team_coaches: [{ id: "c1", team_id: TEAM, user_id: COACH, role: "head_coach" }],
    team_members: MEMBERS,
    attendance: ids.map((id, i) => ({ id: `a${i}`, team_id: TEAM, user_id: id, date: TODAY, status: "present", arrived_at: null })),
    boat_lineups: [{
      id: "L1", team_id: TEAM, name: "Varsity 8+", boat_class: "8+", practice_date: TODAY, practice_start_time: "15:30:00",
      published_at: iso(-0.5), created_at: iso(-1), seats,
    }],
    seat_swap_requests: [],
    team_conditions: [{ team_id: TEAM, place_name: "Harbor City, Massachusetts", latitude: 42.36, longitude: -71.06, max_wind_mph: 15, max_gust_mph: 22, min_water_temp_f: null, stop_for_lightning: true, practice_hours: 2 }],
    team_water_temps: [],
    planned_absences: [],
    practice_attendance: [],
    parent_contacts: [{ id: "pc1", team_id: TEAM, athlete_id: ATHLETE, parent_name: "Chris Ellis", parent_email: "chris@example.com", relationship: "parent", created_at: iso(-20) }],
    parent_email_settings: [],
    parent_email_notes: [],
    team_board_posts: [{ id: "p1", team_id: TEAM, user_id: COACH, author_id: COACH, content: "Bus leaves 6:15 Saturday.", created_at: iso(-0.2), pinned: true, profiles: P(COACH) }],
    team_events: [{ id: "e1", team_id: TEAM, coach_id: COACH, title: "Head of the Harbor", event_type: "race", date: day(3), start_time: "08:00", location: "Harbor Boathouse" }],
    team_captains: [],
    team_polls: [],
    team_poll_votes: [],
    race_lineups: [],
    race_plans: [],
    makeups: [],
  };
}

function applyFilters(rows, params) {
  let out = rows;
  for (const [k, v] of params) {
    if (["select", "order", "limit", "offset", "on_conflict"].includes(k)) continue;
    const m = /^(eq|neq|in|gte|lte|gt|lt|is)\.(.*)$/.exec(v);
    if (!m) continue;
    const [, op, val] = m;
    out = out.filter((r) => {
      if (!(k in r)) return true;
      const x = r[k];
      if (op === "eq") return String(x) === val;
      if (op === "neq") return String(x) !== val;
      if (op === "in") return val.replace(/^\(|\)$/g, "").split(",").map((s) => s.replace(/"/g, "")).includes(String(x));
      if (op === "is") return val === "null" ? x == null : true;
      if (op === "gte") return String(x) >= val;
      if (op === "lte") return String(x) <= val;
      return true;
    });
  }
  const limit = Number(params.get("limit"));
  return limit ? out.slice(0, limit) : out;
}

// 48 hours of light wind, so today reads "Go".
function forecast() {
  const time = [], wind = [], gust = [], code = [], temp = [], rain = [];
  for (let d = 0; d < 2; d++) for (let h = 0; h < 24; h++) {
    time.push(`${day(d)}T${String(h).padStart(2, "0")}:00`);
    wind.push(7); gust.push(11); code.push(1); temp.push(55); rain.push(5);
  }
  return { hourly: { time, wind_speed_10m: wind, wind_gusts_10m: gust, weather_code: code, temperature_2m: temp, precipitation_probability: rain } };
}

const RPC = {
  is_team_coach: (ctx) => ctx.userId === COACH,
  boathouse_code: () => ({ code: "4821", expires_at: new Date(Date.now() + 60_000).toISOString(), date: TODAY }),
  boathouse_check_in: (ctx, a) => { const r = ctx.F.attendance.find((x) => x.user_id === a._user_id); if (r) r.arrived_at = new Date().toISOString(); return "checked_in"; },
  boathouse_undo: (ctx, a) => { const r = ctx.F.attendance.find((x) => x.user_id === a._user_id); if (r) r.arrived_at = null; return "undone"; },
  check_in_with_code: (ctx, a) => { if (a._code !== "4821") return "wrong_code"; const r = ctx.F.attendance.find((x) => x.user_id === ctx.userId); if (r) r.arrived_at = new Date().toISOString(); return "checked_in"; },
  request_seat_swap: (ctx, a) => { ctx.F.seat_swap_requests.push({ id: "S9", team_id: TEAM, lineup_id: a._lineup_id, seat_number: 8, user_id: ctx.userId, note: a._note, status: "open", practice_date: TODAY }); return "requested"; },
  cancel_seat_swap: (ctx, a) => { ctx.F.seat_swap_requests = ctx.F.seat_swap_requests.filter((r) => r.id !== a._request_id); return "cancelled"; },
  fill_seat_swap: (ctx, a) => { ctx.F.seat_swap_requests = ctx.F.seat_swap_requests.filter((r) => r.id !== a._request_id); return "filled"; },
  parent_invite_code: () => ({ code: "ABCDEFGH", expires_at: iso(7) }),
  parent_overview: (ctx) => ctx.F.parentLinked === false ? [] : [{
    link_id: "PL1", athlete_name: "Jordan Ellis", team_name: "Harbor City Rowing", today: TODAY,
    practices: [{ date: TODAY, start_time: "15:30:00", boat: "Varsity 8+", boat_class: "8+", seat: 8 }],
    events: [{ title: "Head of the Harbor", type: "race", date: day(3), start_time: "08:00:00", end_time: null, location: "Harbor Boathouse" }],
    races: [], regattas: [],
  }],
  claim_parent_invite: () => "linked",
  team_makeups: (ctx) => ctx.F.makeups,
  finish_makeup: (ctx, a) => { const m = ctx.F.makeups.find((x) => x.user_id === ctx.userId && x.missed_date === a._missed_date); if (!m) return "not_owed"; m.status = "done"; m.note = a._note; return "done"; },
  excuse_makeup: (ctx, a) => { const m = ctx.F.makeups.find((x) => x.user_id === a._user_id && x.missed_date === a._missed_date); if (!m) return "not_owed"; m.status = "excused"; return "excused"; },
  captain_mark_attendance: (ctx, a) => { const r = ctx.F.attendance.find((x) => x.user_id === a._user_id); if (r) r.status = a._status; return "marked"; },
  set_board_post_pinned: (ctx, a) => !!a._pinned,
  vote_in_poll: (ctx, a) => {
    ctx.F.team_poll_votes = ctx.F.team_poll_votes.filter((v) => !(v.poll_id === a._poll_id && v.user_id === ctx.userId));
    ctx.F.team_poll_votes.push({ poll_id: a._poll_id, user_id: ctx.userId, choice: a._choice }); return "voted";
  },
  save_race_plan: (ctx, a) => {
    ctx.F.race_plans = ctx.F.race_plans.filter((p) => p.race_lineup_id !== a._race_lineup_id);
    ctx.F.race_plans.push({ race_lineup_id: a._race_lineup_id, start_plan: a._start, base_plan: a._base, moves: a._moves, sprint_plan: a._sprint, notes: a._notes });
    return "saved";
  },
  leave_parent_access: (ctx) => { ctx.F.parentLinked = false; return "left"; },
};

async function signedIn(page, userId, F) {
  const ctx = { userId, F, calls: [], network: [], writes: [] };
  const user = { id: userId, aud: "authenticated", role: "authenticated", email: F.profiles.find((p) => p.id === userId).email, user_metadata: {}, app_metadata: { provider: "email" }, created_at: iso(-200) };
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
  const token = `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: userId, exp: 4102444800, role: "authenticated" })}.sig`;
  const session = { access_token: token, refresh_token: "r", token_type: "bearer", expires_in: 3600 * 24 * 365, expires_at: 4102444800, user };
  await page.addInitScript(([key, value]) => {
    if (window.top !== window) return; // init scripts run in every frame; only the app's own page needs the session
    localStorage.setItem(key, value);
    localStorage.setItem("crewsync_tour_completed", "true");
    localStorage.setItem("tour_completed", "true");
  }, [`sb-${REF}-auth-token`, JSON.stringify(session)]);
  await mockRoutes(page, ctx, user, session);
  return ctx;
}

async function mockRoutes(page, ctx, user, session) {
  // The live ad script loads Google's ad frames, whose own security notices show up as console errors at random.
  // Keep it out of the test so a page's errors are only ever the app's. The context's route also catches what the
  // app's service worker fetches, which the page's route does not.
  for (const host of ["https://pagead2.googlesyndication.com/**", "https://*.doubleclick.net/**", "https://www.google.com/**"]) {
    await page.context().route(host, (r) => r.abort());
  }
  await page.route("https://api.open-meteo.com/**", (r) => r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify(forecast()) }));
  await page.route(`${SB}/**`, async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const p = url.pathname;
    const json = (body, status = 200, headers = {}) => route.fulfill({ status, contentType: "application/json", headers: { "access-control-allow-origin": "*", ...headers }, body: JSON.stringify(body) });
    if (req.method() === "OPTIONS") return route.fulfill({ status: 204, headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" } });
    if (req.method() !== "GET" && req.method() !== "HEAD") ctx.network.push(`${req.method()} ${p}`);
    if (!user) return p.startsWith("/auth/v1/") ? json({ code: 401, msg: "no session" }, 401) : json([]);
    if (p.startsWith("/auth/v1/user")) return json(user);
    if (p.startsWith("/auth/v1/")) return json(session);
    if (p.startsWith("/functions/v1/")) {
      const fn = p.slice("/functions/v1/".length);
      let body = null;
      try { body = req.postDataJSON(); } catch { body = null; }
      (ctx.fnCalls ??= []).push({ fn, body, auth: req.headers()["authorization"] ?? "" });
      const reply = ctx.fn?.[fn];
      if (typeof reply === "string") {
        return route.fulfill({ status: 200, contentType: "text/event-stream", headers: { "access-control-allow-origin": "*" }, body: reply });
      }
      if (reply && reply.__status) {
        const { __status, ...rest } = reply;
        return json(rest, __status);
      }
      return json(reply ?? {});
    }
    if (p.startsWith("/storage/")) return route.fulfill({ status: 404, body: "" });
    if (p.startsWith("/rest/v1/rpc/")) {
      const fn = p.slice("/rest/v1/rpc/".length);
      let args = {};
      try { args = req.postDataJSON() ?? {}; } catch { args = Object.fromEntries(url.searchParams); }
      ctx.calls.push({ fn, args });
      return json(RPC[fn] ? RPC[fn](ctx, args) : []);
    }
    if (p.startsWith("/rest/v1/")) {
      const table = p.slice("/rest/v1/".length);
      const rows = applyFilters(ctx.F[table] ?? [], url.searchParams);
      const single = (req.headers()["accept"] || "").includes("vnd.pgrst.object");
      const range = { "content-range": `0-${Math.max(rows.length - 1, 0)}/${rows.length}`, "access-control-expose-headers": "content-range" };
      if (req.method() === "HEAD") return route.fulfill({ status: 200, headers: { "access-control-allow-origin": "*", ...range } });
      if (req.method() !== "GET") {
        let body = null;
        try { body = req.postDataJSON(); } catch { body = null; }
        ctx.writes.push({ method: req.method(), table, body, query: url.search });
        if (["team_polls", "team_captains"].includes(table)) {
          if (req.method() === "POST" && body) ctx.F[table].push({ id: `new-${ctx.writes.length}`, created_at: new Date().toISOString(), closes_at: null, ...body });
          if (req.method() === "DELETE") { const gone = new Set(rows); ctx.F[table] = ctx.F[table].filter((r) => !gone.has(r)); }
        }
        return json(single ? rows[0] ?? null : [], 201);
      }
      if (single) return rows[0] ? json(rows[0], 200, range) : json({ code: "PGRST116", message: "no rows" }, 406);
      return json(rows, 200, range);
    }
    return json({});
  });
}

const results = [];
const check = (scenario, name, ok, detail = "") => {
  results.push({ scenario, name, ok: !!ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"}  ${scenario}: ${name}${detail ? ` (${detail})` : ""}`);
};
const lastCall = (ctx, fn) => [...ctx.calls].reverse().find((c) => c.fn === fn);
const PHONE = { width: 390, height: 844 };
const DESKTOP = { width: 1280, height: 900 };

const browser = await chromium.launch();
async function scenario(name, { userId = null, vp = PHONE, F = fixtures(), fn = {} } = {}, body) {
  const context = await browser.newContext({ viewport: vp, timezoneId: TZ, locale: "en-US", colorScheme: "light" });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(`uncaught: ${String(e.message || e).slice(0, 300)}`));
  page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errors.push(m.text().slice(0, 300)); });
  const ctx = userId ? await signedIn(page, userId, F) : { F, calls: [], network: [], writes: [] };
  if (!userId) await mockRoutes(page, ctx, null, null);
  ctx.fn = fn;
  const go = async (p) => {
    await page.goto(BASE + p, { waitUntil: "networkidle", timeout: 30000 });
    if (new URL(page.url()).pathname !== p.split("?")[0]) await page.goto(BASE + p, { waitUntil: "networkidle", timeout: 30000 });
    await page.keyboard.press("Escape").catch(() => {});
    await page.waitForTimeout(800);
  };
  const shot = (n) => page.screenshot({ path: path.join(OUT, `${name}-${n}.png`) }).catch(() => {});
  try {
    await body({ page, ctx, go, shot, c: (n, ok, d) => check(name, n, ok, d) });
  } catch (e) {
    const lines = String(e.message || e).split("\n");
    const why = lines.filter((l) => /intercepts|waiting for|not enabled|not visible/.test(l)).slice(-2).join(" / ");
    const dialog = await page.locator("[role=dialog]").first().innerText().catch(() => "");
    check(name, "finished without a script error", false, `${lines[0].slice(0, 160)} ${why.slice(0, 200)}${dialog ? ` | open dialog: ${dialog.slice(0, 120)}` : ""}`);
    await shot("error");
  }
  check(name, "no errors in the page", errors.length === 0, errors.slice(0, 3).join(" | "));
  const stray = ctx.network.filter((n) => /functions\/v1\/(send|notify|push|email)/i.test(n));
  check(name, "no notification or email function called", stray.length === 0, stray.join(", "));
  await context.close();
}
const visible = async (loc) => { try { await loc.first().waitFor({ state: "visible", timeout: 8000 }); return true; } catch { return false; } };

// Public pages
await scenario("public", { vp: DESKTOP }, async ({ page, go, shot, c }) => {
  await go("/"); await shot("landing");
  c("landing page shows", await visible(page.getByText(/CrewSync/)));
  await go("/pricing"); await shot("pricing");
  const pricing = await page.locator("body").innerText();
  c("pricing shows $49, $79, $129 and $199", ["$49", "$79", "$129", "$199"].every((p) => pricing.includes(p)));
  await go("/terms"); await shot("terms");
  c("terms dated December 10, 2026", (await page.locator("body").innerText()).includes("December 10, 2026"));
  await go("/coaches"); await shot("coaches");
  c("coaches page shows", (await page.locator("body").innerText()).length > 200);
  await go("/auth"); await shot("signin");
  c("sign-in page shows", await visible(page.locator("input[type=email]")));
});

// Coach: Today
await scenario("coach-today", {
  userId: COACH, vp: DESKTOP,
  F: Object.assign(fixtures(), { seat_swap_requests: [{ id: "S1", team_id: TEAM, lineup_id: "L1", seat_number: 5, user_id: ids[3], note: "Dentist", status: "open", practice_date: TODAY, created_at: iso(-0.1) }] }),
}, async ({ page, ctx, go, shot, c }) => {
  await go("/coach/today"); await shot("1");
  c("go or no-go panel shows", await visible(page.getByText("Go or no-go")));
  c("forecast says Go", await visible(page.getByText(/^Go$/)));
  c("coach can change the limits", await visible(page.getByRole("button", { name: /Limits/ })));
  c("open seats panel shows Riley's seat", await visible(page.getByText("Open seats")) && await visible(page.getByText(/Riley Brooks/)));
  await page.getByRole("button", { name: /Attendance/ }).first().click();
  c("check-in screen link shows", await visible(page.getByRole("link", { name: /Open check-in screen/ })));
  const put = page.getByRole("button", { name: /Put in/ }).first();
  const label = await put.innerText().catch(() => "");
  await put.click();
  await page.waitForTimeout(800); await shot("2-filled");
  const call = lastCall(ctx, "fill_seat_swap");
  c("Put in sends the right request and sub", call?.args?._request_id === "S1" && call?.args?._sub_user_id === ids[8], `${label.split("\n")[0]}; ${JSON.stringify(call?.args)}`);
  c("filled message shows", await visible(page.getByText(/Sub is in/)));
});

// Coach: boathouse check-in screen
await scenario("checkin-screen", { userId: COACH, vp: DESKTOP }, async ({ page, ctx, go, shot, c }) => {
  await go(`/checkin/${TEAM}`); await shot("1");
  c("today's code shows", await visible(page.getByText("4821")));
  c("roster tiles show", await visible(page.getByRole("button", { name: /Maya Chen/ })));
  await page.getByLabel("Find your name").fill("maya");
  await page.getByRole("button", { name: /Maya Chen/ }).click();
  await page.waitForTimeout(600); await shot("2-checked-in");
  const call = lastCall(ctx, "boathouse_check_in");
  c("tapping a name checks that athlete in", call?.args?._user_id === ids[1] && call?.args?._team_id === TEAM, JSON.stringify(call?.args));
  c("confirmation shows", await visible(page.getByText(/Maya is checked in/)));
  await page.getByRole("button", { name: /Not me/ }).click();
  await page.waitForTimeout(500);
  c("Not me undoes it", lastCall(ctx, "boathouse_undo")?.args?._user_id === ids[1]);
});

// Athlete: Today tab
await scenario("athlete-today", { userId: ATHLETE }, async ({ page, ctx, go, shot, c }) => {
  await go("/dashboard"); await shot("1");
  c("boathouse code box shows", await visible(page.getByPlaceholder("0000")));
  await page.getByPlaceholder("0000").fill("1111");
  await page.getByRole("button", { name: /^Check in$/ }).click();
  c("wrong code is refused", await visible(page.getByText(/didn't match/)));
  await page.getByPlaceholder("0000").fill("4821");
  await page.getByRole("button", { name: /^Check in$/ }).click();
  await page.waitForTimeout(600); await shot("2-checked-in");
  c("right code checks in", lastCall(ctx, "check_in_with_code")?.args?._code === "4821" && lastCall(ctx, "check_in_with_code")?.args?._team_id === TEAM);
  c("code box goes away once checked in", !(await page.getByPlaceholder("0000").isVisible().catch(() => false)));
  c("go or no-go shows, read-only", await visible(page.getByText("Go or no-go")) && !(await page.getByRole("button", { name: /Limits/ }).isVisible().catch(() => false)));
  c("lineup shows the athlete's boat", await visible(page.getByText("Varsity 8+")));
  await page.getByRole("button", { name: /Give up your seat/ }).click();
  await page.getByLabel("Reason for your coach").fill("Sick");
  await page.getByRole("button", { name: /Give up my seat/ }).click();
  await page.waitForTimeout(600); await shot("3-gave-up");
  const call = lastCall(ctx, "request_seat_swap");
  c("give up seat sends the lineup and reason", call?.args?._lineup_id === "L1" && call?.args?._note === "Sick", JSON.stringify(call?.args));
  c("take it back shows after", await visible(page.getByRole("button", { name: /Take it back/ })));
  await page.getByRole("button", { name: /Take it back/ }).click();
  await page.waitForTimeout(500);
  c("take it back cancels the request", lastCall(ctx, "cancel_seat_swap")?.args?._request_id === "S9");
});

// Athlete who is a captain and the cox of tomorrow's race: make-up, captain tools, race plan, poll, shout-out
await scenario("athlete-team-tools", {
  userId: ATHLETE,
  F: Object.assign(fixtures(), {
    team_captains: [{ team_id: TEAM, user_id: ATHLETE, added_by: COACH }],
    makeups: [{ user_id: ATHLETE, name: "Jordan Ellis", missed_date: day(-2), title: "Practice workout", detail: "3 x 2k at rate 24", status: "owed", note: null }],
    team_polls: [{ id: "PO1", team_id: TEAM, author_id: COACH, question: "Saturday row: 7 or 8 AM?", options: ["7 AM", "8 AM"], closes_at: null, created_at: iso(-0.1) }],
    team_poll_votes: [{ poll_id: "PO1", user_id: ids[1], choice: 1 }],
    race_lineups: [{ id: "RL1", team_id: TEAM, race_name: "Head of the Harbor", race_date: day(1), boat_class: "4+", seats: [
      { seat_number: 0, user_id: ATHLETE, name: "Jordan Ellis" }, { seat_number: 1, user_id: ids[1], name: "Maya Chen" }] }],
  }),
}, async ({ page, ctx, go, shot, c }) => {
  ctx.F.team_board_posts.push({ id: "p2", team_id: TEAM, author_id: ids[1], category: "shout_out", content: "New 2k best for Maya Chen: 6:41.0, down from 6:45.0.", created_at: iso(-0.05), is_pinned: false, profiles: ctx.F.profiles.find((p) => p.id === ids[1]) });
  await go("/dashboard"); await shot("1");
  // Captain tools
  c("captain tools show for a captain", await visible(page.getByText("Captain tools")));
  const href = await page.getByRole("link", { name: "Open check-in screen" }).first().getAttribute("href").catch(() => "");
  c("captains can open the check-in screen", href === `/checkin/${TEAM}?from=athlete`, href);
  await page.getByRole("button", { name: "Take attendance" }).click();
  await page.getByRole("button", { name: "Maya Chen is not here" }).click();
  await page.waitForTimeout(600);
  const mark = lastCall(ctx, "captain_mark_attendance");
  c("a captain marks a teammate not here", mark?.args?._user_id === ids[1] && mark?.args?._status === "absent" && mark?.args?._team_id === TEAM, JSON.stringify(mark?.args));
  c("the captain sees it saved", await visible(page.getByText("Maya Chen marked not here.")));
  // Make-up
  c("the make-up owed shows", await visible(page.getByText(/3 x 2k at rate 24/)));
  await page.getByRole("button", { name: "I did it" }).click();
  await page.getByLabel("Note for your coach").fill("Home erg");
  await page.getByRole("button", { name: "Mark done" }).click();
  await page.waitForTimeout(600); await shot("2-makeup-done");
  const fin = lastCall(ctx, "finish_makeup");
  c("marking it done sends the day and the note", fin?.args?._missed_date === day(-2) && fin?.args?._note === "Home erg", JSON.stringify(fin?.args));
  c("done message shows", await visible(page.getByText(/Marked done/)));
  // Race plan, as the cox
  c("the cox sees tomorrow's race plan card", await visible(page.getByText(/Tomorrow: Head of the Harbor/)));
  await page.getByRole("button", { name: /Write the plan/ }).click();
  await page.getByLabel("Start", { exact: true }).fill("3/4, 1/2, 3/4, full, 15 high");
  await page.getByLabel("Moves and calls", { exact: true }).fill("Power 10 at the bridge");
  await page.getByRole("button", { name: "Save plan" }).click();
  await page.waitForTimeout(800); await shot("3-race-plan");
  const plan = lastCall(ctx, "save_race_plan");
  c("saving sends the plan for that race", plan?.args?._race_lineup_id === "RL1" && plan?.args?._moves === "Power 10 at the bridge", JSON.stringify(plan?.args));
  c("the saved plan shows on the card", await visible(page.getByText("Power 10 at the bridge")));
  // Poll
  c("the team poll shows", await visible(page.getByText("Saturday row: 7 or 8 AM?")));
  c("a captain can ask a poll", await visible(page.getByRole("button", { name: /Ask the team/ })));
  await page.getByRole("button", { name: /^7 AM/ }).click();
  await page.waitForTimeout(800); await shot("4-voted");
  const vote = lastCall(ctx, "vote_in_poll");
  c("voting sends the poll and answer", vote?.args?._poll_id === "PO1" && vote?.args?._choice === 0, JSON.stringify(vote?.args));
  c("the vote shows as yours", await visible(page.getByText(/7 AM \(your vote\)/)));
  // Board: shout-out label, and a captain can pin
  await page.getByRole("button", { name: /Team board/ }).first().click();
  await page.waitForTimeout(600);
  c("a shout-out shows as a new best", await visible(page.getByText("new best")));
  await page.getByTitle("Pin").first().click();
  await page.waitForTimeout(500);
  c("a captain pins through the checked call", !!lastCall(ctx, "set_board_post_pinned"));
});

// Coach: make-ups, polls and captains
await scenario("coach-team-tools", {
  userId: COACH, vp: DESKTOP,
  F: Object.assign(fixtures(), {
    team_captains: [{ team_id: TEAM, user_id: ids[1], added_by: COACH }],
    makeups: [
      { user_id: ids[2], name: "Sam Ortiz", missed_date: day(-1), title: "60 min steady", detail: "UT2", status: "owed", note: null },
      { user_id: ids[3], name: "Riley Brooks", missed_date: day(-2), title: "Practice workout", detail: "3 x 2k", status: "done", note: "Rowed at home" }],
    team_polls: [{ id: "PO1", team_id: TEAM, author_id: COACH, question: "Saturday row: 7 or 8 AM?", options: ["7 AM", "8 AM"], closes_at: null, created_at: iso(-0.1) }],
    team_poll_votes: ids.slice(0, 7).map((id, i) => ({ poll_id: "PO1", user_id: id, choice: i % 2 })),
  }),
}, async ({ page, ctx, go, shot, c }) => {
  await go("/coach/today"); await shot("1");
  c("make-up panel shows the count", await visible(page.getByText("1 owed, 1 done")));
  c("a finished make-up shows the athlete's note", await visible(page.getByText(/Rowed at home/)));
  await page.getByTestId("makeup-panel").getByRole("button", { name: "Excuse" }).click();
  await page.waitForTimeout(600);
  const ex = lastCall(ctx, "excuse_makeup");
  c("Excuse sends that athlete and day", ex?.args?._user_id === ids[2] && ex?.args?._missed_date === day(-1), JSON.stringify(ex?.args));
  c("the poll shows who hasn't answered", await visible(page.getByText(/Not answered: Eli Fischer, Zoe Grant/)));
  await page.getByTestId("polls-panel").getByRole("button", { name: /Ask the team/ }).click();
  await page.getByLabel("Poll question").fill("Team dinner Friday?");
  await page.getByLabel("Answer 1").fill("Yes");
  await page.getByLabel("Answer 2").fill("No");
  await page.getByRole("button", { name: "Post poll" }).click();
  await page.waitForTimeout(800); await shot("2-poll");
  const w = ctx.writes.find((x) => x.table === "team_polls" && x.method === "POST");
  c("posting a poll saves the question and answers", w?.body?.question === "Team dinner Friday?" && JSON.stringify(w?.body?.options) === '["Yes","No"]' && w?.body?.author_id === COACH, JSON.stringify(w?.body));
  c("the new poll shows", await visible(page.getByText("Team dinner Friday?")));
  c("current captain shows", await visible(page.getByRole("button", { name: "Remove Maya Chen as captain" })));
  await page.getByRole("combobox", { name: "Add a captain" }).click();
  await page.getByRole("option", { name: "Sam Ortiz" }).click();
  await page.waitForTimeout(600); await shot("3-captain");
  const cap = ctx.writes.find((x) => x.table === "team_captains" && x.method === "POST");
  c("adding a captain saves that athlete", cap?.body?.user_id === ids[2] && cap?.body?.team_id === TEAM, JSON.stringify(cap?.body));
  await page.getByRole("button", { name: "Remove Maya Chen as captain" }).click();
  await page.waitForTimeout(600);
  c("removing a captain deletes that row", ctx.writes.some((x) => x.table === "team_captains" && x.method === "DELETE" && x.query.includes(ids[1])));
});

// Coach: parent view code
await scenario("coach-parent-code", { userId: COACH, vp: DESKTOP }, async ({ page, ctx, go, shot, c }) => {
  await go("/coach/today");
  await page.locator("nav[aria-label=Main] button").filter({ hasText: /^Team$/ }).first().click({ force: true });
  await page.getByText("Parent Emails", { exact: true }).first().click();
  await page.waitForTimeout(800); await shot("1");
  c("parent contact shows", await visible(page.getByText(/Chris Ellis/)));
  await page.getByRole("button", { name: "Parent view code" }).first().click();
  await page.waitForTimeout(600); await shot("2-code");
  c("code is made for that contact", lastCall(ctx, "parent_invite_code")?.args?._contact_id === "pc1");
  c("code shows as ABCD-EFGH", await visible(page.getByText("ABCD-EFGH")));
});

// Parent: signed in
await scenario("parent-signed-in", { userId: PARENT }, async ({ page, ctx, go, shot, c }) => {
  await go("/parent"); await shot("1");
  c("athlete's schedule shows", await visible(page.getByRole("heading", { name: "Jordan Ellis" })) && await visible(page.getByText(/Varsity 8\+/)));
  c("upcoming race shows", await visible(page.getByText(/Head of the Harbor/)));
  c("nothing editable for the parent", (await page.getByRole("button", { name: /Edit|Delete|Save/ }).count()) === 0);
  const box = page.getByPlaceholder("ABCD-EFGH");
  await box.fill("wxyz-2345");
  await page.getByRole("button", { name: "Connect" }).click();
  await page.waitForTimeout(500);
  c("Connect sends the code", typeof lastCall(ctx, "claim_parent_invite")?.args?._code === "string", JSON.stringify(lastCall(ctx, "claim_parent_invite")?.args));
  await page.getByRole("button", { name: /Stop following Jordan/ }).click();
  await page.getByRole("button", { name: "Stop following" }).click();
  await page.waitForTimeout(600); await shot("2-left");
  c("Stop following ends that link", lastCall(ctx, "leave_parent_access")?.args?._link_id === "PL1");
});

// Parent: signed out
await scenario("parent-signed-out", {}, async ({ page, go, shot, c }) => {
  await go("/parent"); await shot("1");
  const link = page.getByRole("link", { name: "Sign in" });
  c("sign in link comes back to the parent page", (await link.getAttribute("href").catch(() => "")) === "/auth?next=/parent");
});

await browser.close();
fs.writeFileSync(path.join(OUT, "results.json"), JSON.stringify(results, null, 2));
// Every screen of the coach Team tab opens without an error
const COACH_TOOLS = ["Lineup Builder", "Seat Racing", "AI Lineup Optimizer", "Coach AI Assistant", "Lineup History",
  "Practice Calendar", "Practice Log", "On-Water Results", "Boat Performance", "Generate Team Plan",
  "Import Your Existing Plan", "Team Plans", "Erg Assignments", "Erg Results", "Team Leaderboard", "Workout History",
  "Concept2", "Coaching Staff", "Team Branding", "Direct Messages", "Message Board", "Team Overview & Season Recap",
  "Season Management", "Multi-Season Analytics", "Regattas", "Recruiting Hub", "Recruiting Gaps", "Parent Emails",
  "Equipment Inventory"];
const openTool = async (page, label) => {
  await page.getByRole("button", { name: "Team", exact: true }).first().click();
  await page.waitForTimeout(400);
  await page.getByText(label, { exact: true }).first().click();
  await page.waitForTimeout(900);
};
for (const vp of [["desktop", DESKTOP], ["phone", PHONE]]) {
  await scenario(`coach-every-tool-${vp[0]}`, { userId: COACH, vp: vp[1] }, async ({ page, go, shot, c }) => {
    let current = "Today";
    const perTool = {};
    page.on("pageerror", (e) => (perTool[current] ??= []).push(String(e.message || e).slice(0, 160)));
    page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) (perTool[current] ??= []).push(m.text().slice(0, 160)); });
    await go("/coach/today");
    for (const label of COACH_TOOLS) {
      current = label;
      try {
        await openTool(page, label);
        const crashed = await page.getByText("Something went wrong").first().isVisible().catch(() => false);
        c(`${label} opens`, !crashed && !(perTool[label]?.length), (perTool[label] ?? []).slice(0, 2).join(" | "));
      } catch (e) {
        c(`${label} opens`, false, String(e.message || e).split("\n")[0].slice(0, 160));
        await shot(`fail-${label.replace(/\W+/g, "-")}`);
        await go("/coach/today");
      }
    }
    current = "Settings";
    await page.getByRole("button", { name: "Settings", exact: true }).first().click();
    await page.waitForTimeout(800);
    c("Settings opens", !(await page.getByText("Something went wrong").first().isVisible().catch(() => false)) && !(perTool.Settings?.length), (perTool.Settings ?? []).join(" | "));
  });
}

// Every athlete tab opens without an error
await scenario("athlete-every-tab", { userId: ATHLETE }, async ({ page, go, shot, c }) => {
  await go("/dashboard");
  for (const tab of ["Today", "Plan", "Team", "Settings"]) {
    await page.getByRole("button", { name: tab, exact: true }).last().click();
    await page.waitForTimeout(900); await shot(tab);
    c(`${tab} tab opens`, !(await page.getByText("Something went wrong").first().isVisible().catch(() => false)));
  }
});

// Coach AI features: the screen sends the right request and shows the answer
const sseText = (t) => [
  ["message_start", { type: "message_start", message: { usage: { input_tokens: 1 } } }],
  ["content_block_start", { type: "content_block_start", index: 0, content_block: { type: "text", text: "" } }],
  ["content_block_delta", { type: "content_block_delta", index: 0, delta: { type: "text_delta", text: t } }],
  ["message_stop", { type: "message_stop" }],
].map(([e, d]) => `event: ${e}\ndata: ${JSON.stringify(d)}\n\n`).join("");
await scenario("coach-ai", {
  userId: COACH, vp: DESKTOP,
  fn: {
    "chat-coach-team": sseText("Put Jordan Ellis at stroke this week."),
    "analyze-recruiting-gaps": { gaps: [{ position: "cox", side: "either", urgency: "immediate", reason: "Only one coxswain on the roster.", target_2k_watts: 0 }], roster_health_score: 72, graduation_risk: "Three seniors graduate in June.", recommendations: ["Recruit a second coxswain"], priority_recruit_profile: "A freshman coxswain." },
  },
}, async ({ page, ctx, go, shot, c }) => {
  await go("/coach/today");
  await openTool(page, "Coach AI Assistant");
  await page.getByPlaceholder("Ask about your team...").fill("Who should stroke?");
  await page.getByPlaceholder("Ask about your team...").press("Enter");
  c("the coach's answer shows", await visible(page.getByText("Put Jordan Ellis at stroke this week.")));
  const chat = (ctx.fnCalls ?? []).find((x) => x.fn === "chat-coach-team");
  c("chat sends the team and the coach's sign-in", chat?.body?.team_id === TEAM && /^Bearer .+/.test(chat?.auth ?? ""), JSON.stringify(chat?.body ?? {}).slice(0, 120));
  await shot("1-chat");
  await openTool(page, "Recruiting Gaps");
  await page.getByRole("button", { name: /AI Analysis/ }).first().click();
  c("recruiting analysis shows", await visible(page.getByText("Three seniors graduate in June.")));
  await shot("2-recruiting");
  ctx.fn["analyze-recruiting-gaps"] = { __status: 503, error: "The AI is busy right now. Please try again in a minute." };
  await page.waitForTimeout(700);
  await page.getByRole("button", { name: /AI Analysis/ }).first().click();
  c("an AI outage shows a plain message", await visible(page.getByText("The AI is busy right now. Please try again in a minute.")));
  await shot("3-busy");
});

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length} passed, ${failed.length} failed`);
process.exit(failed.length ? 1 : 0);
