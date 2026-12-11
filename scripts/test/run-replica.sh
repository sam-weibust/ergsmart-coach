#!/usr/bin/env bash
# Applies every December 2026 migration, in order and twice each, on top of
# a copy of the live schema (scripts/test/replica/live_schema.sql), so a
# wrong table, column, policy or function name fails here and not in prod.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
BIN="${PG_BIN:-$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | sort -V | tail -1)}"
if [[ -z "$BIN" || ! -x "$BIN/initdb" ]]; then echo "replica check skipped: no local Postgres found"; exit 0; fi
DIR="$(mktemp -d)"; RUN=()
if [[ "$(id -u)" == "0" ]]; then chown postgres "$DIR"; RUN=(runuser -u postgres --); fi
PORT="${PG_TEST_PORT:-54332}"
cleanup() { "${RUN[@]}" "$BIN/pg_ctl" -D "$DIR/data" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$DIR"; }
trap cleanup EXIT
"${RUN[@]}" "$BIN/initdb" -D "$DIR/data" -A trust -U postgres >/dev/null
"${RUN[@]}" "$BIN/pg_ctl" -D "$DIR/data" -o "-p $PORT -k $DIR" -l "$DIR/log" -w start >/dev/null
export PGOPTIONS="-c client_min_messages=warning"
PSQL=(psql -h "$DIR" -p "$PORT" -U postgres -d postgres -v ON_ERROR_STOP=1 -q)
"${PSQL[@]}" -f "$ROOT/scripts/test/replica/live_schema.sql"
for f in "$ROOT"/supabase/migrations/2026120[7-9]*.sql "$ROOT"/supabase/migrations/202612[1-3]*.sql; do
  [[ -e "$f" ]] || continue
  "${PSQL[@]}" -f "$f" || { echo "FAIL: $(basename "$f") does not apply on the live schema"; exit 1; }
  "${PSQL[@]}" -f "$f" >/dev/null 2>&1 || { echo "FAIL: $(basename "$f") is not safe to run twice"; exit 1; }
  echo "ok  $(basename "$f")"
done
PGOPTIONS="" "${PSQL[@]}" -f "$ROOT/scripts/test/replica/checks.sql" 2>&1 | sed -n "s/^.*NOTICE:  //p; /ERROR/p"
rc="${PIPESTATUS[0]}"; [[ "$rc" == 0 ]] || exit "$rc"
# Then the same scenario checks as run-sql.sh, now on the real policies.
for f in "$ROOT"/scripts/test/sql/[1-9]*.sql; do
  PGOPTIONS="" "${PSQL[@]}" -f "$f" 2>&1 | sed -n "s/^.*NOTICE:  //p; /Database checks/p; /ERROR/p" | grep -vE "^PASS"
  rc="${PIPESTATUS[0]}"; [[ "$rc" == 0 ]] || { echo "FAIL: $(basename "$f") on the live schema"; exit "$rc"; }
done
