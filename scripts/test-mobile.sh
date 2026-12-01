#!/usr/bin/env bash
set -euo pipefail

# Prefer explicit CI/local environment values; otherwise load the ignored local
# env file, falling back to the repository's public example configuration.
if [[ -z "${NEXT_PUBLIC_SUPABASE_URL:-}" || -z "${NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:-}" ]]; then
  ENV_FILE=".env.local"
  [[ -f "$ENV_FILE" ]] || ENV_FILE=".env.example"
  if [[ -f "$ENV_FILE" ]]; then
    set -a
    # shellcheck disable=SC1090
    source "$ENV_FILE"
    set +a
  fi
fi

: "${NEXT_PUBLIC_SUPABASE_URL:?Set NEXT_PUBLIC_SUPABASE_URL in the environment or .env.local}"
: "${NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:?Set NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY in the environment or .env.local}"

BASE_URL="${BASE_URL:-http://127.0.0.1:3000}"
export NEXT_PUBLIC_SUPABASE_URL NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY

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
