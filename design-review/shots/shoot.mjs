// Screenshots of CrewSync's main screens with Supabase mocked out, so signed-in
// screens render without a real account. Usage:
//   node design-review/shots/shoot.mjs <baseUrl> <outDir>
// Runs in CI (.github/workflows/design-screenshots.yml); nothing here talks to
// the real Supabase project: every request to it is answered from fixtures.
import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";

const [, , BASE = "http://localhost:4173", OUT = "shots"] = process.argv;
fs.mkdirSync(OUT, { recursive: true });

const REF = "clmesnkdwohtvduzdgex";
const SB = `https://${REF}.supabase.co`;
const TEAM = "11111111-1111-4111-8111-111111111111";
const COACH = "22222222-2222-4222-8222-222222222222";
const ATHLETE = "33333333-3333-4333-8333-333333333333";
const now = new Date();
const day = (n) => new Date(now.getTime() + n * 86400000).toISOString().slice(0, 10);
const iso = (n) => new Date(now.getTime() + n * 86400000).toISOString();

const names = ["Jordan Ellis", "Maya Chen", "Sam Ortiz", "Riley Brooks", "Noah Patel", "Ava Kim", "Liam Walsh", "Zoe Grant", "Eli Fischer"];
const athleteIds = names.map((_, i) => `4444444${i}-4444-4444-8444-44444444444${i}`);
athleteIds[0] = ATHLETE;

const profile = (id, full_name, extra = {}) => ({
  id, full_name, username: full_name.toLowerCase().replace(/ /g, ""), email: `${full_name.split(" ")[0].toLowerCase()}@example.com`,
  user_type: "rower", role: "rower", avatar_url: null, onboarding_completed: true, last_active_at: iso(0),
  best_2k_seconds: 400 + names.indexOf(full_name) * 4, weight: 75, height: 183, grad_year: 2027, school: "Harbor City High",
  ...extra,
});

const PROFILES = [
  profile(COACH, "Dana Reyes", { user_type: "coach", role: "coach" }),
  ...names.map((n, i) => profile(athleteIds[i], n)),
];
const F_profile = (id) => PROFILES.find((p) => p.id === id) ?? null;
const MEMBERS = athleteIds.map((id, i) => ({ id: `m${i}`, team_id: TEAM, user_id: id, role: "athlete", side: i % 2 ? "port" : "starboard", joined_at: iso(-100), profiles: F_profile(id), profile: F_profile(id) }));
const F = {
  profiles: PROFILES,
  user_tour_progress: [COACH, ...athleteIds].map((id) => ({ user_id: id, completed: true, skipped: false, started_at: iso(-30) })),
  teams: [{ id: TEAM, name: "Harbor City Rowing", coach_id: COACH, join_code: "HARBOR", primary_color: "#0B2545", logo_url: null, created_at: iso(-200), slug: "harbor-city", team_members: MEMBERS }],
  team_coaches: [{ id: "c1", team_id: TEAM, user_id: COACH, role: "head_coach" }],
  team_members: MEMBERS,
  attendance: athleteIds.map((id, i) => ({ id: `a${i}`, team_id: TEAM, user_id: id, date: day(0), status: i === 4 ? "absent" : "present" })),
  erg_workouts: Array.from({ length: 8 }, (_, i) => ({
    id: `w${i}`, user_id: ATHLETE, workout_date: day(-i * 2), workout_type: i % 3 ? "steady_state" : "2k", distance: i % 3 ? 10000 : 2000,
    duration: i % 3 ? "00:42:10" : "00:06:41.2", avg_split: i % 3 ? "00:02:06.5" : "00:01:40.3", avg_watts: i % 3 ? 172 : 347, stroke_rate: i % 3 ? 20 : 32, avg_heart_rate: 158, created_at: iso(-i * 2),
  })),
  erg_scores: athleteIds.map((id, i) => ({ id: `s${i}`, user_id: id, team_id: TEAM, test_type: "2k", distance: 2000, time_seconds: 395 + i * 5, split_seconds: (395 + i * 5) / 4, watts: 360 - i * 12, recorded_at: day(-10), created_at: iso(-10), profiles: F_profile(id) })),
  erg_assignments: [{ id: "ea1", team_id: TEAM, coach_id: COACH, title: "3 x 2000m @ 2k +6", description: "Rate 24, 5' rest", pieces: [{ distance: 2000 }, { distance: 2000 }, { distance: 2000 }], assigned_to: ["all"], scheduled_date: day(0), status: "active", created_at: iso(-1) }],
  erg_assignment_results: athleteIds.slice(0, 5).map((id, i) => ({ id: `r${i}`, assignment_id: "ea1", athlete_id: id, status: i < 3 ? "completed" : "pending", completed_at: i < 3 ? iso(0) : null })),
  team_board_posts: [
    { id: "p1", team_id: TEAM, user_id: COACH, author_id: COACH, content: "Bus leaves 6:15 Saturday for the Head of the Harbor. Bring your unis.", created_at: iso(-0.2), pinned: true, profiles: F_profile(COACH) },
    { id: "p2", team_id: TEAM, user_id: athleteIds[2], author_id: athleteIds[2], content: "Can someone swap the 4 seat with me Thursday?", created_at: iso(-1), profiles: F_profile(athleteIds[2]) },
  ],
  team_events: [{ id: "e1", team_id: TEAM, coach_id: COACH, title: "Head of the Harbor", event_type: "race", date: day(3), start_time: "08:00", location: "Harbor Boathouse" }],
  regattas: [{ id: "g1", name: "Head of the Harbor", start_date: day(3), location: "Harbor City, MA" }],
};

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

async function mockSupabase(page, userId) {
  const user = { id: userId, aud: "authenticated", role: "authenticated", email: F.profiles.find((p) => p.id === userId).email, user_metadata: {}, app_metadata: { provider: "email" }, created_at: iso(-200) };
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
  const token = `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: userId, exp: 4102444800, role: "authenticated" })}.sig`;
  const session = { access_token: token, refresh_token: "r", token_type: "bearer", expires_in: 3600 * 24 * 365, expires_at: 4102444800, user };
  await page.addInitScript(([key, value]) => {
    localStorage.setItem(key, value);
    localStorage.setItem("crewsync_tour_completed", "true");
    localStorage.setItem("tour_completed", "true");
  }, [`sb-${REF}-auth-token`, JSON.stringify(session)]);

  await page.route(`${SB}/**`, async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const p = url.pathname;
    const json = (body, status = 200, headers = {}) => route.fulfill({ status, contentType: "application/json", headers: { "access-control-allow-origin": "*", ...headers }, body: JSON.stringify(body) });
    if (req.method() === "OPTIONS") return route.fulfill({ status: 204, headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" } });
    if (p.startsWith("/auth/v1/user")) return json(user);
    if (p.startsWith("/auth/v1/")) return json(session);
    if (p.startsWith("/functions/v1/")) return json({});
    if (p.startsWith("/storage/")) return route.fulfill({ status: 404, body: "" });
    if (p.startsWith("/rest/v1/rpc/")) return json(p.endsWith("is_team_coach") ? userId === COACH : []);
    if (p.startsWith("/rest/v1/")) {
      const table = p.slice("/rest/v1/".length);
      const rows = applyFilters(F[table] ?? [], url.searchParams);
      const single = (req.headers()["accept"] || "").includes("vnd.pgrst.object");
      const range = { "content-range": `0-${Math.max(rows.length - 1, 0)}/${rows.length}` };
      if (req.method() === "HEAD") return route.fulfill({ status: 200, headers: { "access-control-allow-origin": "*", "access-control-expose-headers": "content-range", ...range } });
      if (req.method() !== "GET") return json(single ? rows[0] ?? null : [], 201);
      if (single) return rows[0] ? json(rows[0], 200, range) : json({ code: "PGRST116", message: "no rows" }, 406);
      return json(rows, 200, { ...range, "access-control-expose-headers": "content-range" });
    }
    return json({});
  });
}

const PHONE = { width: 390, height: 844 };
const DESKTOP = { width: 1440, height: 900 };

const shots = [
  { name: "01-landing-desktop", path: "/", vp: DESKTOP },
  { name: "02-landing-phone", path: "/", vp: PHONE },
  { name: "03-coaches-desktop", path: "/coaches", vp: DESKTOP },
  { name: "04-pricing-desktop", path: "/pricing", vp: DESKTOP },
  { name: "05-signin-desktop", path: "/auth", vp: DESKTOP },
  { name: "06-coach-today-phone", path: "/coach/today", vp: PHONE, user: COACH },
  { name: "07-coach-today-desktop", path: "/coach/today", vp: DESKTOP, user: COACH },
  { name: "08-athlete-today-phone", path: "/dashboard", vp: PHONE, user: ATHLETE },
  { name: "09-athlete-team-phone", path: "/dashboard", vp: PHONE, user: ATHLETE, tab: /^Team$/ },
  { name: "10-athlete-plan-phone", path: "/dashboard", vp: PHONE, user: ATHLETE, tab: /^Plan$/ },
  { name: "11-athlete-settings-phone", path: "/dashboard", vp: PHONE, user: ATHLETE, tab: /^Settings$/ },
];

const report = [];
const browser = await chromium.launch();
for (const s of shots) {
  const ctx = await browser.newContext({ viewport: s.vp, deviceScaleFactor: 2, colorScheme: "light" });
  const page = await ctx.newPage();
  if (s.user) await mockSupabase(page, s.user);
  else await page.route(`${SB}/**`, (r) => r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: "[]" }));
  try {
    await page.goto(BASE + s.path, { waitUntil: "networkidle", timeout: 30000 });
    // Signed-in users get redirected to their home first; go to the target again.
    if (s.user && new URL(page.url()).pathname !== s.path) await page.goto(BASE + s.path, { waitUntil: "networkidle", timeout: 30000 });
    let clicked = null;
    if (s.tab) {
      const btn = page.locator("nav[aria-label=Main] button").filter({ hasText: s.tab }).first();
      if (await btn.count()) { await btn.click({ force: true, timeout: 5000 }); clicked = await btn.innerText(); await page.waitForTimeout(800); }
    }
    await page.keyboard.press("Escape").catch(() => {});
    await page.waitForTimeout(1200);
    await page.screenshot({ path: path.join(OUT, `${s.name}.png`), fullPage: false });
    const info = await page.evaluate(() => {
      const css = (el) => (el ? getComputedStyle(el) : null);
      const header = document.querySelector("header");
      const nav = document.querySelector("nav[aria-label=Main]");
      return {
        path: location.pathname,
        bodyBg: css(document.body)?.backgroundColor,
        bodyFont: css(document.body)?.fontFamily,
        headerBg: css(header)?.backgroundColor ?? null,
        navTabs: nav ? [...nav.querySelectorAll("button")].map((b) => b.innerText.trim()) : null,
        svgCount: document.querySelectorAll("svg").length,
        panels: document.querySelectorAll(".panel").length,
        text: document.body.innerText.replace(/\s+/g, " ").slice(0, 600),
      };
    });
    report.push({ name: s.name, clicked, ...info });
    console.log("shot", s.name, page.url());
  } catch (e) {
    console.log("failed", s.name, String(e).slice(0, 200));
  }
  await ctx.close();
}
await browser.close();
fs.writeFileSync(path.join(OUT, "report.json"), JSON.stringify(report, null, 2));
