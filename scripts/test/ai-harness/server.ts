// Captures the handler each edge function passes to serve(), so tests can call it.
type H = (req: Request) => Response | Promise<Response>;
export function serve(h: H): void {
  (globalThis as any).__handlers ??= [];
  (globalThis as any).__handlers.push(h);
}
