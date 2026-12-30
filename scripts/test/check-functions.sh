#!/usr/bin/env bash
# Type-checks the edge functions changed in December 2026 with Deno, using
# local stand-ins for the remote imports so no network is needed. Skips if
# Deno is not installed.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
DENO="${DENO:-$(command -v deno || true)}"
if [[ -z "$DENO" ]]; then echo "function type check skipped: deno not installed"; exit 0; fi
cd "$ROOT/supabase/functions"
FILES=(send-parent-emails practice-no-show-alert weekly-coach-summary team-calendar-feed
       generate-team-plan import-team-plan parse-workout-image chat-coach-team optimize-race-lineup
       analyze-seat-race analyze-recruiting-gaps analyze-workouts analyze-performance generate-season-report
       create-notification send-notification stripe-create-checkout suggest-boat-lineup)
"$DENO" check --quiet --import-map="$ROOT/scripts/test/deno-stubs/import_map.json" \
  "${FILES[@]/%//index.ts}"
echo "function type check passed (${#FILES[@]} functions)"
