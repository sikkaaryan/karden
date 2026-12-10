#!/usr/bin/env bash
set -euo pipefail

# Mobile layout tests mock every Supabase RPC. Use an isolated local URL by
# default so CI never opens a connection to the production project.
export NEXT_PUBLIC_SUPABASE_URL="${MOBILE_TEST_SUPABASE_URL:-http://127.0.0.1:54321}"
export NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY="${MOBILE_TEST_SUPABASE_PUBLISHABLE_KEY:-sb_publishable_mobile_test}"

BASE_URL="${BASE_URL:-http://127.0.0.1:3000}"

if curl -fsS "$BASE_URL" >/dev/null 2>&1; then
  echo "Using existing app at $BASE_URL"
  BASE_URL="$BASE_URL" node scripts/mobile-layout-test.mjs && BASE_URL="$BASE_URL" node scripts/lobby-responsive-test.mjs
  exit $?
fi

./node_modules/.bin/next dev --hostname 127.0.0.1 > /tmp/karden-mobile-test-server.log 2>&1 &
SERVER_PID=$!
trap 'kill "$SERVER_PID" 2>/dev/null || true' EXIT

for _ in $(seq 1 60); do
  if curl -fsS "$BASE_URL" >/dev/null 2>&1; then
    BASE_URL="$BASE_URL" node scripts/mobile-layout-test.mjs && BASE_URL="$BASE_URL" node scripts/lobby-responsive-test.mjs
    exit $?
  fi
  sleep 1
done

cat /tmp/karden-mobile-test-server.log
echo "App server did not become ready at $BASE_URL" >&2
exit 1
