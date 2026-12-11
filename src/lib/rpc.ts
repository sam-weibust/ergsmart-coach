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

// Tables added by the same migrations, read and written through one
// untyped door until the generated types are refreshed.
type Result = { data: unknown; error: { message: string } | null };
interface Query extends PromiseLike<Result> {
  eq: (col: string, v: unknown) => Query;
  in: (col: string, v: unknown[]) => Query;
  gte: (col: string, v: unknown) => Query;
  limit: (n: number) => Query;
  order: (col: string, opts?: { ascending?: boolean }) => Query;
  maybeSingle: () => PromiseLike<Result>;
}
interface Filter extends PromiseLike<{ error: { message: string } | null }> {
  eq: (col: string, v: unknown) => Filter;
}
type Untyped = {
  from: (table: string) => {
    select: (cols: string) => Query;
    upsert: (row: Record<string, unknown>, opts: { onConflict: string }) => PromiseLike<{ error: { message: string } | null }>;
    insert: (row: Record<string, unknown>) => PromiseLike<{ error: { message: string } | null }>;
    delete: () => Filter;
  };
};

export function fromTable(table: string) {
  return (supabase as unknown as Untyped).from(table);
}
