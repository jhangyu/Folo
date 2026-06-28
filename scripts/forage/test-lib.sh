#!/usr/bin/env bash
# Shared test library for server integration tests
# Source this file at the top of each test script:
#   source "$(dirname "$0")/test-lib.sh"

# ─────────────────────────────────────────────────────────────────────────────
# Colors
# ─────────────────────────────────────────────────────────────────────────────
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[0;33m'
NC='\033[0m'

# ─────────────────────────────────────────────────────────────────────────────
# Counters
# ─────────────────────────────────────────────────────────────────────────────
PASS=0
FAIL=0
SKIP=0
FAILURES=""

# ─────────────────────────────────────────────────────────────────────────────
# require_server BASE_URL
#
# Exit immediately if the server is not reachable at BASE_URL/health.
# This is THE false-positive fix: vitest unit tests pass with all deps mocked,
# but this guard ensures integration tests only run against a real live server.
# ─────────────────────────────────────────────────────────────────────────────
require_server() {
  local base_url="${1:-}"
  if [ -z "$base_url" ]; then
    echo -e "${RED}ERROR${NC} require_server: BASE_URL argument is required" >&2
    exit 1
  fi

  local code
  code=$(curl -s -o /dev/null -w "%{http_code}" --max-time 5 "${base_url}/health" 2>/dev/null || echo "000")

  if [ "$code" != "200" ]; then
    echo -e "${RED}ERROR${NC} Server not reachable at ${base_url}/health (HTTP ${code})" >&2
    echo -e "${RED}ERROR${NC} Start the server before running integration tests." >&2
    exit 1
  fi

  echo -e "${GREEN}INFO${NC}  Server is up at ${base_url} (health check → HTTP 200)"
}

# ─────────────────────────────────────────────────────────────────────────────
# check LABEL EXPECTED_CODE ACTUAL_CODE BODY
#
# Compare HTTP status codes and increment PASS or FAIL counters.
# ─────────────────────────────────────────────────────────────────────────────
check() {
  local label="${1:-unknown}"
  local expected_code="${2:-}"
  local actual_code="${3:-}"
  local body="${4:-}"

  if [ "$actual_code" = "$expected_code" ]; then
    echo -e "  ${GREEN}PASS${NC} ${label} (HTTP ${actual_code})"
    PASS=$((PASS + 1))
  else
    echo -e "  ${RED}FAIL${NC} ${label} — expected ${expected_code}, got ${actual_code}"
    echo "       body: $(echo "$body" | head -c 300)"
    FAIL=$((FAIL + 1))
    FAILURES="${FAILURES}\n  - ${label} (expected ${expected_code}, got ${actual_code})"
  fi
}

# ─────────────────────────────────────────────────────────────────────────────
# check_json_field LABEL BODY JQ_EXPRESSION EXPECTED_VALUE
#
# Validate a JSON field in a response body using python3.
# JQ_EXPRESSION is a dot-notation path, e.g. ".status" or ".data.code"
#
# Example:
#   check_json_field "status field" "$BODY" ".status" "ok"
# ─────────────────────────────────────────────────────────────────────────────
check_json_field() {
  local label="${1:-unknown}"
  local body="${2:-}"
  local jq_expr="${3:-}"
  local expected="${4:-}"

  if [ -z "$body" ]; then
    echo -e "  ${RED}FAIL${NC} ${label} — empty response body"
    FAIL=$((FAIL + 1))
    FAILURES="${FAILURES}\n  - ${label} (empty body)"
    return
  fi

  # Convert dot-notation like ".data.code" to python dict access ["data"]["code"]
  local py_path
  py_path=$(echo "$jq_expr" | python3 -c "
import sys
expr = sys.stdin.read().strip()
# Strip leading dot
parts = expr.lstrip('.').split('.')
access = ''.join('[\"' + p + '\"]' for p in parts if p)
print('d' + access)
" 2>/dev/null || echo "")

  if [ -z "$py_path" ]; then
    echo -e "  ${YELLOW}SKIP${NC} ${label} — could not parse jq expression: ${jq_expr}"
    SKIP=$((SKIP + 1))
    return
  fi

  local actual
  actual=$(echo "$body" | python3 -c "
import sys, json
try:
    d = json.load(sys.stdin)
    val = ${py_path}
    print(str(val))
except Exception as e:
    print('__ERROR__:' + str(e))
" 2>/dev/null || echo "__ERROR__:python3 failed")

  if echo "$actual" | grep -q "^__ERROR__:"; then
    local errmsg="${actual#__ERROR__:}"
    echo -e "  ${RED}FAIL${NC} ${label} — JSON parse error: ${errmsg}"
    echo "       body: $(echo "$body" | head -c 300)"
    FAIL=$((FAIL + 1))
    FAILURES="${FAILURES}\n  - ${label} (JSON error: ${errmsg})"
  elif [ "$actual" = "$expected" ]; then
    echo -e "  ${GREEN}PASS${NC} ${label} (${jq_expr} = ${actual})"
    PASS=$((PASS + 1))
  else
    echo -e "  ${RED}FAIL${NC} ${label} — expected ${jq_expr}=${expected}, got ${actual}"
    FAIL=$((FAIL + 1))
    FAILURES="${FAILURES}\n  - ${label} (${jq_expr}: expected '${expected}', got '${actual}')"
  fi
}

# ─────────────────────────────────────────────────────────────────────────────
# check_no_5xx LABEL CODE
#
# Pass if HTTP code is numeric and < 500, fail otherwise.
# ─────────────────────────────────────────────────────────────────────────────
check_no_5xx() {
  local label="${1:-unknown}"
  local code="${2:-000}"

  if [ -z "$code" ] || ! echo "$code" | grep -qE '^[0-9]+$'; then
    echo -e "  ${RED}FAIL${NC} ${label} — non-numeric HTTP code: '${code}'"
    FAIL=$((FAIL + 1))
    FAILURES="${FAILURES}\n  - ${label} (non-numeric code: ${code})"
    return
  fi

  if [ "$code" -lt 500 ]; then
    echo -e "  ${GREEN}PASS${NC} ${label} (HTTP ${code}, no 5xx)"
    PASS=$((PASS + 1))
  else
    echo -e "  ${RED}FAIL${NC} ${label} — got HTTP ${code} (5xx error)"
    FAIL=$((FAIL + 1))
    FAILURES="${FAILURES}\n  - ${label} (got 5xx: ${code})"
  fi
}

# ─────────────────────────────────────────────────────────────────────────────
# auth_setup BASE_URL
#
# Create a test user with a unique email, sign in, and capture a session cookie.
# Exports:
#   COOKIE_JAR        — path to temp file with session cookies
#   AUTH_EMAIL        — the generated test email address
#   AUTH_COOKIE_WORKS — "true" if session validation succeeded
# ─────────────────────────────────────────────────────────────────────────────
auth_setup() {
  local base_url="${1:-}"
  if [ -z "$base_url" ]; then
    echo -e "${RED}ERROR${NC} auth_setup: BASE_URL argument is required" >&2
    exit 1
  fi

  # Reuse existing session if COOKIE_JAR is already set and valid
  if [ -n "${COOKIE_JAR:-}" ] && [ -f "$COOKIE_JAR" ] && [ "${AUTH_COOKIE_WORKS:-}" = "true" ]; then
    echo -e "  ${GREEN}INFO${NC}  auth_setup: reusing existing session (${AUTH_EMAIL})"
    return 0
  fi

  local ts
  ts=$(date +%s)
  AUTH_EMAIL="integration-test-${ts}@test.local"
  AUTH_COOKIE_WORKS="false"
  COOKIE_JAR=$(mktemp /tmp/test-lib-cookies-XXXXX.txt)

  # Sign up
  local signup_resp signup_code signup_body
  signup_resp=$(curl -s -w "\n%{http_code}" \
    --max-time 15 \
    -X POST "${base_url}/better-auth/sign-up/email" \
    -H "Content-Type: application/json" \
    -d "{\"name\":\"integration-test\",\"email\":\"${AUTH_EMAIL}\",\"password\":\"IntegrationTest123!\"}" \
    2>/dev/null)
  signup_code=$(echo "$signup_resp" | tail -1)
  signup_body=$(echo "$signup_resp" | sed '$d')

  if [ "$signup_code" != "200" ] && [ "$signup_code" != "201" ]; then
    echo -e "  ${YELLOW}WARN${NC} auth_setup: sign-up returned HTTP ${signup_code}"
    echo "       body: $(echo "$signup_body" | head -c 200)"
  fi

  # Sign in and capture cookie
  local signin_resp signin_code signin_body
  signin_resp=$(curl -s -w "\n%{http_code}" \
    --max-time 15 \
    -c "$COOKIE_JAR" \
    -X POST "${base_url}/better-auth/sign-in/email" \
    -H "Content-Type: application/json" \
    -d "{\"email\":\"${AUTH_EMAIL}\",\"password\":\"IntegrationTest123!\"}" \
    2>/dev/null)
  signin_code=$(echo "$signin_resp" | tail -1)
  signin_body=$(echo "$signin_resp" | sed '$d')

  if [ "$signin_code" != "200" ] && [ "$signin_code" != "201" ]; then
    echo -e "  ${YELLOW}WARN${NC} auth_setup: sign-in returned HTTP ${signin_code}"
    echo "       body: $(echo "$signin_body" | head -c 200)"
    return
  fi

  # Validate session via cookie
  local session_resp session_code session_body
  session_resp=$(curl -s -w "\n%{http_code}" \
    --max-time 10 \
    -b "$COOKIE_JAR" \
    "${base_url}/better-auth/get-session" \
    2>/dev/null)
  session_code=$(echo "$session_resp" | tail -1)
  session_body=$(echo "$session_resp" | sed '$d')

  if [ "$session_code" = "200" ]; then
    # Verify user email in response
    local session_email
    session_email=$(echo "$session_body" | python3 -c \
      "import sys,json; d=json.load(sys.stdin); print(d.get('user',{}).get('email',''))" \
      2>/dev/null || echo "")
    if [ -n "$session_email" ]; then
      AUTH_COOKIE_WORKS="true"
      echo -e "  ${GREEN}INFO${NC}  auth_setup: cookie-based auth ready (${AUTH_EMAIL})"
    else
      echo -e "  ${YELLOW}WARN${NC} auth_setup: session response missing user.email"
    fi
  else
    echo -e "  ${YELLOW}WARN${NC} auth_setup: get-session returned HTTP ${session_code}"
  fi

  export COOKIE_JAR AUTH_EMAIL AUTH_COOKIE_WORKS
}

# ─────────────────────────────────────────────────────────────────────────────
# auth_curl BASE_URL [curl_args...]
#
# Curl wrapper that includes the session cookie jar captured by auth_setup.
# Returns body + HTTP code on last line (same format as raw curl -w "\n%{http_code}").
# ─────────────────────────────────────────────────────────────────────────────
auth_curl() {
  local base_url="${1:-}"
  shift || true

  if [ -z "${COOKIE_JAR:-}" ] || [ ! -f "$COOKIE_JAR" ]; then
    echo -e "${RED}ERROR${NC} auth_curl: COOKIE_JAR not set — run auth_setup first" >&2
    echo "000"
    return 1
  fi

  curl -s -w "\n%{http_code}" \
    --max-time 15 \
    -b "$COOKIE_JAR" \
    "$@" \
    2>/dev/null
}

# ─────────────────────────────────────────────────────────────────────────────
# auth_cleanup
#
# Remove temporary files created by auth_setup.
# ─────────────────────────────────────────────────────────────────────────────
auth_cleanup() {
  if [ -n "${COOKIE_JAR:-}" ] && [ -f "$COOKIE_JAR" ]; then
    rm -f "$COOKIE_JAR"
  fi
}

# ─────────────────────────────────────────────────────────────────────────────
# print_summary
#
# Print pass/fail/skip results and exit with the FAIL count as exit code.
# ─────────────────────────────────────────────────────────────────────────────
print_summary() {
  echo ""
  echo "=========================================="
  echo -e "Results: ${GREEN}${PASS} passed${NC}, ${RED}${FAIL} failed${NC}, ${YELLOW}${SKIP} skipped${NC}"
  if [ "$FAIL" -gt 0 ]; then
    echo -e "\nFailures:${FAILURES}"
  fi
  echo "=========================================="

  auth_cleanup

  exit "$FAIL"
}
