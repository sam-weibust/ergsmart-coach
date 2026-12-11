import { supabase } from "@/integrations/supabase/client";

// Database functions added by the December 2026 migrations aren't in the
// generated types yet, so they're called through this one untyped door.
type Rpc = (
  fn: string,
  args?: Record<string, unknown>,
) => PromiseLike<{ data: unknown; error: { message: string; code?: string } | null }>;

export function callRpc<T = unknown>(fn: string, args?: Record<string, unknown>) {
  return (supabase.rpc as unknown as Rpc).call(supabase, fn, args) as PromiseLike<{
    data: T | null;
    error: { message: string; code?: string } | null;
  }>;
}
