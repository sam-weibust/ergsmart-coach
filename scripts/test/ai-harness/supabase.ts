// In-memory stand-in for supabase-js, for the AI function tests.
// deno-lint-ignore-file no-explicit-any
export type SupabaseClient = any;

export const db: {
  tables: Record<string, any[]>;
  coaches: Record<string, string[]>; // team_id -> coach user ids
  tokens: Record<string, string>;     // access token -> user id
  writes: { table: string; op: string; row: any }[];
  failTables: Set<string>;
} = { tables: {}, coaches: {}, tokens: {}, writes: [], failTables: new Set() };

export function resetDb() {
  db.tables = {}; db.coaches = {}; db.tokens = {}; db.writes = []; db.failTables = new Set();
}

class Query {
  private filters: ((r: any) => boolean)[] = [];
  private mode: "one" | "maybe" | null = null;
  private lim: number | null = null;
  private op = "select";
  private payload: any = null;
  constructor(private table: string) {}
  select() { return this; }
  insert(row: any) { this.op = "insert"; this.payload = row; return this; }
  upsert(row: any) { this.op = "upsert"; this.payload = row; return this; }
  update(row: any) { this.op = "update"; this.payload = row; return this; }
  delete() { this.op = "delete"; return this; }
  eq(c: string, v: any) { this.filters.push((r) => r[c] === v); return this; }
  neq(c: string, v: any) { this.filters.push((r) => r[c] !== v); return this; }
  in(c: string, vs: any[]) { this.filters.push((r) => (vs ?? []).includes(r[c])); return this; }
  gte(c: string, v: any) { this.filters.push((r) => r[c] == null || r[c] >= v); return this; }
  lte(c: string, v: any) { this.filters.push((r) => r[c] == null || r[c] <= v); return this; }
  gt(c: string, v: any) { return this.gte(c, v); }
  lt(c: string, v: any) { return this.lte(c, v); }
  not(c: string, _op: string, _v: any) { this.filters.push((r) => r[c] != null); return this; }
  is() { return this; }
  or() { return this; }
  order() { return this; }
  range() { return this; }
  limit(n: number) { this.lim = n; return this; }
  maybeSingle() { this.mode = "maybe"; return this; }
  single() { this.mode = "one"; return this; }
  then(res: (v: any) => any, rej?: (e: any) => any) {
    return Promise.resolve(this.run()).then(res, rej);
  }
  private run() {
    if (db.failTables.has(this.table)) return { data: null, error: { message: `relation "${this.table}" does not exist` } };
    if (this.op !== "select") {
      db.writes.push({ table: this.table, op: this.op, row: this.payload });
      const rows = Array.isArray(this.payload) ? this.payload : [this.payload ?? {}];
      const withId = rows.map((r: any, i: number) => ({ id: `${this.table}-${db.writes.length}-${i}`, ...r }));
      if (this.mode) return { data: withId[0], error: null };
      return { data: withId, error: null };
    }
    let rows = (db.tables[this.table] ?? []).filter((r) => this.filters.every((f) => f(r)));
    if (this.lim != null) rows = rows.slice(0, this.lim);
    if (this.mode) return { data: rows[0] ?? null, error: null };
    return { data: rows, error: null };
  }
}

export function createClient(..._args: any[]): any {
  return {
    from: (t: string) => new Query(t),
    rpc: (name: string, args: any) => {
      if (name === "is_team_coach") {
        return Promise.resolve({ data: (db.coaches[args._team_id] ?? []).includes(args._user_id), error: null });
      }
      if (name === "check_ai_circuit") return Promise.resolve({ data: false, error: null });
      if (name === "get_daily_ai_usage") return Promise.resolve({ data: { total_calls: 0, total_tokens: 0 }, error: null });
      return Promise.resolve({ data: null, error: null }); // cache miss, counters
    },
    auth: {
      getUser: (token: string) => {
        const id = db.tokens[token];
        return Promise.resolve(id ? { data: { user: { id } }, error: null } : { data: { user: null }, error: { message: "bad jwt" } });
      },
    },
    storage: { from: () => ({ upload: () => Promise.resolve({ data: {}, error: null }) }) },
  };
}
