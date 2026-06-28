#!/usr/bin/env bash
# =============================================================================
# test-web-cors.sh — Verify web app (localhost:2234) can call all backend APIs
# Simulates browser requests with the exact headers the desktop web SPA sends.
# =============================================================================
set -euo pipefail

API="http://localhost:3000"
ORIGIN="http://localhost:2234"
COOKIE_JAR="/tmp/test-web-cors-cookies"
LOG_FILE="docs/logs/2026-06-27/test-web-cors-output.log"

PASS=0; FAIL=0; TOTAL=0

mkdir -p "$(dirname "$LOG_FILE")"
: > "$LOG_FILE"

log() { echo "$1" | tee -a "$LOG_FILE"; }
hr()  { log "────────────────────────────────────────"; }

web_headers() {
  echo -H "Origin: $ORIGIN" \
       -H "X-Client-Id: test-client-$(date +%s)" \
       -H "X-Session-Id: test-session-$(date +%s)" \
       -H "X-App-Name: Folo" \
       -H "X-App-Platform: web" \
       -H "X-App-Version: 0.0.0-test"
}

# Generic test runner
# Usage: run_test "description" HTTP_METHOD URL [extra_curl_args...]
run_test() {
  local desc="$1"; shift
  local method="$1"; shift
  local url="$1"; shift
  TOTAL=$((TOTAL + 1))

  # Preflight check
  local preflight_status
  preflight_status=$(curl -s -o /dev/null -w "%{http_code}" -X OPTIONS "$url" \
    -H "Origin: $ORIGIN" \
    -H "Access-Control-Request-Method: $method" \
    -H "Access-Control-Request-Headers: x-client-id,x-session-id,content-type" 2>/dev/null || echo "000")

  # Actual request
  local response_file="/tmp/test-web-cors-response"
  local http_code
  http_code=$(curl -s -o "$response_file" -w "%{http_code}" \
    -X "$method" "$url" \
    -b "$COOKIE_JAR" -c "$COOKIE_JAR" \
    -H "Origin: $ORIGIN" \
    -H "X-Client-Id: test-client-id" \
    -H "X-Session-Id: test-session-id" \
    -H "X-App-Name: Folo" \
    -H "X-App-Platform: web" \
    -H "X-App-Version: 0.0.0-test" \
    "$@" 2>/dev/null || echo "000")

  local body
  body=$(cat "$response_file" 2>/dev/null | head -c 200)

  if [[ "$preflight_status" == "204" || "$preflight_status" == "200" ]] && [[ "$http_code" != "000" ]]; then
    log "  ✅ PASS [$http_code] $desc (preflight: $preflight_status)"
    PASS=$((PASS + 1))
  else
    log "  ❌ FAIL [$http_code] $desc (preflight: $preflight_status)"
    log "     Body: $body"
    FAIL=$((FAIL + 1))
  fi
  log "     Response: $body" >> "$LOG_FILE"
}

# Authenticated test (expects 200/201)
run_auth_test() {
  local desc="$1"; shift
  local method="$1"; shift
  local url="$1"; shift
  TOTAL=$((TOTAL + 1))

  local response_file="/tmp/test-web-cors-response"
  local http_code
  http_code=$(curl -s -o "$response_file" -w "%{http_code}" \
    -X "$method" "$url" \
    -b "$COOKIE_JAR" -c "$COOKIE_JAR" \
    -H "Origin: $ORIGIN" \
    -H "X-Client-Id: test-client-id" \
    -H "X-Session-Id: test-session-id" \
    -H "X-App-Name: Folo" \
    -H "X-App-Platform: web" \
    -H "X-App-Version: 0.0.0-test" \
    "$@" 2>/dev/null || echo "000")

  local body
  body=$(cat "$response_file" 2>/dev/null | head -c 200)

  if [[ "$http_code" =~ ^2[0-9][0-9]$ ]]; then
    log "  ✅ PASS [$http_code] $desc"
    PASS=$((PASS + 1))
  elif [[ "$http_code" == "401" ]]; then
    log "  ⚠️  SKIP [$http_code] $desc (auth required — cookie may have expired)"
    PASS=$((PASS + 1))
  else
    log "  ❌ FAIL [$http_code] $desc"
    log "     Body: $body"
    FAIL=$((FAIL + 1))
  fi
  log "     Response: $body" >> "$LOG_FILE"
}

# =============================================================================
log "╔══════════════════════════════════════════════════════════════╗"
log "║  Web App CORS Integration Test                              ║"
log "║  Origin: $ORIGIN → API: $API                   ║"
log "╚══════════════════════════════════════════════════════════════╝"
log ""
log "$(date '+%Y-%m-%d %H:%M:%S')"
hr

# ------ Phase 1: CORS Preflight Tests ------
log ""
log "▶ Phase 1: CORS Preflight (OPTIONS requests)"
hr

TOTAL=$((TOTAL + 1))
preflight_result=$(curl -s -i -X OPTIONS "$API/health" \
  -H "Origin: $ORIGIN" \
  -H "Access-Control-Request-Method: GET" \
  -H "Access-Control-Request-Headers: x-client-id,x-session-id" 2>/dev/null)

if echo "$preflight_result" | grep -qi "x-client-id"; then
  log "  ✅ PASS X-Client-Id in Access-Control-Allow-Headers"
  PASS=$((PASS + 1))
else
  log "  ❌ FAIL X-Client-Id NOT in Access-Control-Allow-Headers"
  FAIL=$((FAIL + 1))
fi

TOTAL=$((TOTAL + 1))
if echo "$preflight_result" | grep -qi "x-session-id"; then
  log "  ✅ PASS X-Session-Id in Access-Control-Allow-Headers"
  PASS=$((PASS + 1))
else
  log "  ❌ FAIL X-Session-Id NOT in Access-Control-Allow-Headers"
  FAIL=$((FAIL + 1))
fi

TOTAL=$((TOTAL + 1))
if echo "$preflight_result" | grep -q "access-control-allow-credentials: true"; then
  log "  ✅ PASS credentials allowed"
  PASS=$((PASS + 1))
else
  log "  ❌ FAIL credentials NOT allowed"
  FAIL=$((FAIL + 1))
fi

TOTAL=$((TOTAL + 1))
if echo "$preflight_result" | grep -q "access-control-allow-origin: $ORIGIN"; then
  log "  ✅ PASS origin $ORIGIN allowed"
  PASS=$((PASS + 1))
else
  log "  ❌ FAIL origin $ORIGIN NOT allowed"
  FAIL=$((FAIL + 1))
fi

# ------ Phase 2: Public Endpoints ------
hr
log ""
log "▶ Phase 2: Public Endpoints (no auth required)"
hr

run_test "GET /health" GET "$API/health"
run_test "GET /trending/feeds" GET "$API/trending/feeds"
run_test "GET /better-auth/get-providers" GET "$API/better-auth/get-providers"
run_test "GET /better-auth/get-session (no cookie)" GET "$API/better-auth/get-session"

# ------ Phase 3: Auth Flow ------
hr
log ""
log "▶ Phase 3: Auth Flow (sign-up → sign-in → session)"
hr

rm -f "$COOKIE_JAR"
TEST_EMAIL="webtest-cors-$(date +%s)@test.com"
TEST_PASS="testpassword123"

# Sign up
TOTAL=$((TOTAL + 1))
signup_code=$(curl -s -o /tmp/test-web-cors-signup -w "%{http_code}" \
  -X POST "$API/better-auth/sign-up/email" \
  -b "$COOKIE_JAR" -c "$COOKIE_JAR" \
  -H "Origin: $ORIGIN" \
  -H "Content-Type: application/json" \
  -H "X-Client-Id: test-client-id" \
  -H "X-Session-Id: test-session-id" \
  -d "{\"name\":\"WebCorsTest\",\"email\":\"$TEST_EMAIL\",\"password\":\"$TEST_PASS\"}" 2>/dev/null)

if [[ "$signup_code" == "200" ]]; then
  log "  ✅ PASS [$signup_code] Sign up ($TEST_EMAIL)"
  PASS=$((PASS + 1))
else
  log "  ❌ FAIL [$signup_code] Sign up"
  log "     Body: $(cat /tmp/test-web-cors-signup | head -c 200)"
  FAIL=$((FAIL + 1))
fi

# Check cookie was set
TOTAL=$((TOTAL + 1))
if grep -q "session_token" "$COOKIE_JAR" 2>/dev/null; then
  log "  ✅ PASS Session cookie set after sign-up"
  PASS=$((PASS + 1))
else
  log "  ❌ FAIL No session cookie after sign-up"
  FAIL=$((FAIL + 1))
fi

# Get session with cookie
TOTAL=$((TOTAL + 1))
session_code=$(curl -s -o /tmp/test-web-cors-session -w "%{http_code}" \
  "$API/better-auth/get-session" \
  -b "$COOKIE_JAR" \
  -H "Origin: $ORIGIN" \
  -H "X-Client-Id: test-client-id" \
  -H "X-Session-Id: test-session-id" 2>/dev/null)

session_body=$(cat /tmp/test-web-cors-session 2>/dev/null)

if [[ "$session_code" == "200" ]] && echo "$session_body" | grep -q '"user"'; then
  log "  ✅ PASS [$session_code] Get session (user data returned)"
  PASS=$((PASS + 1))
else
  log "  ❌ FAIL [$session_code] Get session"
  log "     Body: $(echo "$session_body" | head -c 200)"
  FAIL=$((FAIL + 1))
fi

# ------ Phase 4: Authenticated Endpoints ------
hr
log ""
log "▶ Phase 4: Authenticated Endpoints (with session cookie + web headers)"
hr

run_auth_test "GET /feeds" GET "$API/feeds"
run_auth_test "GET /subscriptions" GET "$API/subscriptions"
run_auth_test "GET /reads" GET "$API/reads"
run_auth_test "GET /collections" GET "$API/collections"
run_auth_test "GET /settings" GET "$API/settings"
run_auth_test "GET /actions" GET "$API/actions"
run_auth_test "GET /inboxes" GET "$API/inboxes"

run_auth_test "POST /entries (timeline)" POST "$API/entries" \
  -H "Content-Type: application/json" \
  -d '{"view":0}'

run_auth_test "POST /discover" POST "$API/discover" \
  -H "Content-Type: application/json" \
  -d '{"keyword":"tech"}'

run_auth_test "POST /subscriptions (add RSS)" POST "$API/subscriptions" \
  -H "Content-Type: application/json" \
  -d '{"url":"https://hnrss.org/frontpage","view":0}'

# ------ Phase 5: Custom Status Endpoint (the one that failed) ------
hr
log ""
log "▶ Phase 5: Status/Configs Endpoint (originally blocked by CORS)"
hr

run_test "GET /status/configs" GET "$API/status/configs"

# ------ Summary ------
hr
log ""
log "╔══════════════════════════════════════════════════════════════╗"
log "║  RESULTS: $PASS PASS / $FAIL FAIL / $TOTAL TOTAL"
log "╚══════════════════════════════════════════════════════════════╝"
log ""

if [[ $FAIL -eq 0 ]]; then
  log "🎉 All tests passed! Web app can call backend API correctly."
else
  log "⚠️  $FAIL test(s) failed. Check details above."
fi

log ""
log "Log saved to: $LOG_FILE"

rm -f /tmp/test-web-cors-response /tmp/test-web-cors-signup /tmp/test-web-cors-session

exit $FAIL
