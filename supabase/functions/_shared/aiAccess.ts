import { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2";
import { getCaller, isTeamCoach } from "./callerAuth.ts";
import { jsonError } from "./aiGuard.ts";

/**
 * Who may call an AI edge function.
 *
 * The AI functions run with verify_jwt = false and a service-role client, so
 * without these checks anyone with the public project URL could read a team's
 * roster through them, write plans onto a team, or spend the Anthropic credits.
 *
 * Each helper returns the signed-in user's id, or a Response to send back as-is.
 * The service role key (other functions, cron) is always allowed.
 */

export type Access = { userId: string | null } | Response;

/** Any signed-in user. */
export async function requireSignedIn(
  req: Request,
  supabase: SupabaseClient,
  cors: Record<string, string>,
): Promise<Access> {
  const caller = await getCaller(req, supabase);
  if (!caller) return jsonError(cors, 401, "Please sign in again.");
  return { userId: caller.kind === "user" ? caller.id : null };
}

/** A head coach or staff coach of `teamId`. */
export async function requireTeamCoach(
  req: Request,
  supabase: SupabaseClient,
  teamId: unknown,
  cors: Record<string, string>,
): Promise<Access> {
  if (typeof teamId !== "string" || !teamId) return jsonError(cors, 400, "Missing team_id");
  const caller = await getCaller(req, supabase);
  if (!caller) return jsonError(cors, 401, "Please sign in again.");
  if (caller.kind === "service") return { userId: null };
  if (!(await isTeamCoach(supabase, caller.id, teamId))) {
    return jsonError(cors, 403, "Only this team's coaches can use this.");
  }
  return { userId: caller.id };
}

/** The user named in the request themselves. */
export async function requireSelf(
  req: Request,
  supabase: SupabaseClient,
  userId: unknown,
  cors: Record<string, string>,
): Promise<Access> {
  if (typeof userId !== "string" || !userId) return jsonError(cors, 400, "Missing user_id");
  const caller = await getCaller(req, supabase);
  if (!caller) return jsonError(cors, 401, "Please sign in again.");
  if (caller.kind === "user" && caller.id !== userId) {
    return jsonError(cors, 403, "You can only do this for your own account.");
  }
  return { userId: caller.kind === "user" ? caller.id : null };
}

/** All text blocks of an Anthropic Messages response, joined. Skips thinking blocks. */
export function responseText(result: unknown): string {
  const content = (result as { content?: unknown })?.content;
  if (!Array.isArray(content)) return "";
  return content
    .filter((b) => b && (b as { type?: string }).type === "text")
    .map((b) => String((b as { text?: unknown }).text ?? ""))
    .join("");
}

export type JsonReply<T> = { ok: true; value: T } | { ok: false; reason: string; message: string };

/**
 * Read a JSON answer from a Messages response without ever throwing, so a bad
 * reply reaches the coach as "please try again" (HTTP 502) and is never cached,
 * instead of a raw JSON.parse error (HTTP 500).
 */
export function readJsonReply<T = Record<string, unknown>>(result: unknown): JsonReply<T> {
  const stop = (result as { stop_reason?: string })?.stop_reason;
  const retry = "The AI's answer came back incomplete. Please try again.";
  if (stop === "refusal") {
    return { ok: false, reason: "refusal", message: "The AI couldn't answer this one. Please try again or change the request." };
  }
  if (stop === "max_tokens") return { ok: false, reason: "max_tokens", message: retry };
  const text = responseText(result);
  if (!text.trim()) return { ok: false, reason: "empty", message: retry };
  try {
    const start = text.indexOf("{");
    if (start === -1) return { ok: false, reason: "no-json", message: retry };
    // Structured output is the whole text; otherwise take the first balanced object.
    let depth = 0, inStr = false, esc = false;
    for (let i = start; i < text.length; i++) {
      const ch = text[i];
      if (esc) { esc = false; continue; }
      if (ch === "\\") { esc = true; continue; }
      if (ch === '"') { inStr = !inStr; continue; }
      if (inStr) continue;
      if (ch === "{") depth++;
      else if (ch === "}" && --depth === 0) {
        const value = JSON.parse(text.slice(start, i + 1));
        if (!value || typeof value !== "object" || Array.isArray(value)) break;
        return { ok: true, value: value as T };
      }
    }
    return { ok: false, reason: "unbalanced", message: retry };
  } catch {
    return { ok: false, reason: "bad-json", message: retry };
  }
}

/**
 * Split a prose answer into its named sections. The prompts ask for headings
 * like **TEAM SUMMARY**, but models also write "## Team Summary" or
 * "Team summary:", and the old exact match then showed the coach blank
 * sections. Matching is case-insensitive and accepts bold, # headings and a
 * trailing colon. If no heading is found at all, the whole answer goes in the
 * first section so the coach still sees it.
 */
export function parseSections(text: string, keys: string[]): Record<string, string> {
  const escape = (k: string) => k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+");
  const found: { key: string; start: number; end: number }[] = [];
  for (const key of keys) {
    const re = new RegExp(`(^|\\n)[ \\t]*(?:#{1,6}[ \\t]*)?(?:\\*\\*|__)?[ \\t]*${escape(key)}[ \\t]*(?:\\*\\*|__)?[ \\t]*:?(?:\\*\\*)?[ \\t]*`, "i");
    const m = re.exec(text);
    if (m) found.push({ key, start: m.index + m[1].length, end: m.index + m[0].length });
  }
  const sections: Record<string, string> = {};
  if (found.length === 0) {
    if (text.trim() && keys[0]) sections[keys[0]] = text.trim();
    return sections;
  }
  found.sort((a, b) => a.start - b.start);
  for (let i = 0; i < found.length; i++) {
    const next = found[i + 1]?.start ?? text.length;
    sections[found[i].key] = text.slice(found[i].end, next).trim();
  }
  return sections;
}
