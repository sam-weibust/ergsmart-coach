#!/usr/bin/env bash
# Runs the December 2026 migrations against a throwaway local Postgres and
# checks what they allow. Needs Postgres 15+ binaries; skips if none.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
BIN="${PG_BIN:-$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | sort -V | tail -1)}"
if [[ -z "$BIN" || ! -x "$BIN/initdb" ]]; then
  echo "database checks skipped: no local Postgres found"; exit 0
fi
DIR="$(mktemp -d)"
RUN=()
if [[ "$(id -u)" == "0" ]]; then chown postgres "$DIR"; RUN=(runuser -u postgres --); fi
PORT="${PG_TEST_PORT:-54331}"
cleanup() { "${RUN[@]}" "$BIN/pg_ctl" -D "$DIR/data" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$DIR"; }
trap cleanup EXIT
"${RUN[@]}" "$BIN/initdb" -D "$DIR/data" -A trust -U postgres >/dev/null
"${RUN[@]}" "$BIN/pg_ctl" -D "$DIR/data" -o "-p $PORT -k $DIR" -l "$DIR/log" -w start >/dev/null
export PGOPTIONS="-c client_min_messages=warning"
PSQL=(psql -h "$DIR" -p "$PORT" -U postgres -d postgres -v ON_ERROR_STOP=1 -q)
"${PSQL[@]}" -f "$ROOT/scripts/test/sql/00_stub_schema.sql"
for m in 20261212000000_no_show_alert 20261212000001_team_calendar_feed 20261212000002_planned_absences \
         20261213000000_remove_whoop_sync_jobs 20261213000001_notify_user_rpc \
         20261214000000_boathouse_checkin 20261214000001_go_no_go_conditions 20261214000002_seat_swap 20261214000003_parent_view \
         20261215000000_makeup_workouts 20261215000001_team_captains 20261215000002_team_polls \
         20261215000003_pr_shoutouts 20261215000004_race_plans; do
  "${PSQL[@]}" -f "$ROOT/supabase/migrations/$m.sql"
  # Migrations must be safe to run twice.
  "${PSQL[@]}" -f "$ROOT/supabase/migrations/$m.sql" >/dev/null 2>&1 || { echo "FAIL: $m is not safe to run twice"; exit 1; }
done
for f in "$ROOT"/scripts/test/sql/[1-9]*.sql; do
  PGOPTIONS="" "${PSQL[@]}" -f "$f" 2>&1 | sed -n 's/^.*NOTICE:  //p; /Database checks/p; /ERROR/p'
  rc="${PIPESTATUS[0]}"; [[ "$rc" == 0 ]] || exit "$rc"
done
