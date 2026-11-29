#!/usr/bin/env bash
set -euo pipefail
BASE_URL="${BASE_URL:-http://127.0.0.1:3000}"
if curl -fsS "$BASE_URL" >/dev/null 2>&1; then
  echo "Using existing app at $BASE_URL"
  BASE_URL="$BASE_URL" node scripts/mobile-layout-test.mjs
  exit $?
fi
./node_modules/.bin/next dev --hostname 127.0.0.1 > /tmp/karden-mobile-test-server.log 2>&1 &
SERVER_PID=$!
trap 'kill "$SERVER_PID" 2>/dev/null || true' EXIT
for _ in $(seq 1 60); do
  if curl -fsS "$BASE_URL" >/dev/null 2>&1; then
    BASE_URL="$BASE_URL" node scripts/mobile-layout-test.mjs
    exit $?
  fi
  sleep 1
done
cat /tmp/karden-mobile-test-server.log
echo "App server did not become ready at $BASE_URL" >&2
exit 1
