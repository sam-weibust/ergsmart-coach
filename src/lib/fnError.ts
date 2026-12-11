/**
 * A function that answers with a non-2xx status reaches the caller as
 * "Edge Function returned a non-2xx status code". The functions put a plain
 * message in the body ({ error: "..." }), so show that instead when there is one.
 */
export async function serverMessage(error: any): Promise<string> {
  const fallback = typeof error?.message === "string" ? error.message : "Something went wrong";
  const ctx = error?.context;
  try {
    // context is the fetch Response; clone it so the body can still be read elsewhere.
    const res = ctx && typeof ctx.clone === "function" ? ctx.clone() : ctx;
    if (!res || typeof res.json !== "function") return fallback;
    const body = await res.json();
    return typeof body?.error === "string" && body.error.trim() ? body.error : fallback;
  } catch {
    return fallback;
  }
}
