#!/usr/bin/env bash
# Test authentication flow (better-auth with cookie sessions)
set -euo pipefail
source "$(dirname "$0")/test-lib.sh"

BASE="${1:-http://localhost:3000}"
require_server "$BASE"

echo "=== Authentication Flow Tests — ${BASE} ==="
echo ""

# Cleanup on exit
COOKIE_JAR_AUTH=$(mktemp /tmp/test-auth-cookies-XXXXX.txt)
trap 'rm -f "$COOKIE_JAR_AUTH"' EXIT

# ─────────────────────────────────────────────────────────────────────────────
# Generate a unique test email using timestamp
# ─────────────────────────────────────────────────────────────────────────────
TS=$(date +%s)
TEST_EMAIL="auth-test-${TS}@test.local"
TEST_PASSWORD="AuthTest123!"
TEST_NAME="Auth Test User"

echo "--- [1] Sign Up ---"
RESP=$(curl -s -w "\n%{http_code}" \
  --max-time 15 \
  -X POST "${BASE}/better-auth/sign-up/email" \
  -H "Content-Type: application/json" \
  -d "{\"name\":\"${TEST_NAME}\",\"email\":\"${TEST_EMAIL}\",\"password\":\"${TEST_PASSWORD}\"}" \
  2>/dev/null)
CODE=$(echo "$RESP" | tail -1)
BODY=$(echo "$RESP" | sed '$d')
check_no_5xx "sign-up returns non-5xx" "$CODE"
check_json_field "sign-up body has user.email" "$BODY" ".user.email" "$TEST_EMAIL"

echo ""
echo "--- [2] Sign In (capture cookies) ---"
RESP=$(curl -s -w "\n%{http_code}" \
  --max-time 15 \
  -c "$COOKIE_JAR_AUTH" \
  -X POST "${BASE}/better-auth/sign-in/email" \
  -H "Content-Type: application/json" \
  -d "{\"email\":\"${TEST_EMAIL}\",\"password\":\"${TEST_PASSWORD}\"}" \
  2>/dev/null)
CODE=$(echo "$RESP" | tail -1)
BODY=$(echo "$RESP" | sed '$d')
check_no_5xx "sign-in returns non-5xx" "$CODE"
check_json_field "sign-in body has user.email" "$BODY" ".user.email" "$TEST_EMAIL"

echo ""
echo "--- [3] Get Session (with cookies) ---"
RESP=$(curl -s -w "\n%{http_code}" \
  --max-time 15 \
  -b "$COOKIE_JAR_AUTH" \
  "${BASE}/better-auth/get-session" \
  2>/dev/null)
CODE=$(echo "$RESP" | tail -1)
BODY=$(echo "$RESP" | sed '$d')
check "get-session with cookies returns 200" 200 "$CODE" "$BODY"

# Validate session body contains correct user.email
SESSION_EMAIL=$(echo "$BODY" | python3 -c \
  "import sys,json; d=json.load(sys.stdin); print(d.get('user',{}).get('email',''))" \
  2>/dev/null || echo "")
if [ "$SESSION_EMAIL" = "$TEST_EMAIL" ]; then
  echo -e "  ${GREEN}PASS${NC} session body has user.email = ${TEST_EMAIL}"
  PASS=$((PASS + 1))
else
  echo -e "  ${RED}FAIL${NC} session body user.email mismatch — expected '${TEST_EMAIL}', got '${SESSION_EMAIL}'"
  echo "       body: $(echo "$BODY" | head -c 300)"
  FAIL=$((FAIL + 1))
  FAILURES="${FAILURES}\n  - session body has user.email (expected '${TEST_EMAIL}', got '${SESSION_EMAIL}')"
fi

echo ""
echo "--- [4] Protected endpoint WITH cookies ---"
RESP=$(curl -s -w "\n%{http_code}" \
  --max-time 15 \
  -b "$COOKIE_JAR_AUTH" \
  "${BASE}/subscriptions" \
  2>/dev/null)
CODE=$(echo "$RESP" | tail -1)
BODY=$(echo "$RESP" | sed '$d')
check "GET /subscriptions with cookies returns 200" 200 "$CODE" "$BODY"

echo ""
echo "--- [5] Protected endpoint WITHOUT cookies (auth enforcement) ---"
RESP=$(curl -s -w "\n%{http_code}" \
  --max-time 15 \
  "${BASE}/subscriptions" \
  2>/dev/null)
CODE=$(echo "$RESP" | tail -1)
BODY=$(echo "$RESP" | sed '$d')
check "GET /subscriptions without cookies returns 401" 401 "$CODE" "$BODY"

echo ""
echo "--- [6] Sign Out ---"
RESP=$(curl -s -w "\n%{http_code}" \
  --max-time 15 \
  -b "$COOKIE_JAR_AUTH" \
  -X POST "${BASE}/better-auth/sign-out" \
  -H "Content-Type: application/json" \
  -H "Origin: ${BASE}" \
  -d '{}' \
  2>/dev/null)
CODE=$(echo "$RESP" | tail -1)
BODY=$(echo "$RESP" | sed '$d')
check_no_5xx "sign-out returns non-5xx" "$CODE"

echo ""
echo "--- [7] Session Invalidated After Sign Out ---"
RESP=$(curl -s -w "\n%{http_code}" \
  --max-time 15 \
  -b "$COOKIE_JAR_AUTH" \
  "${BASE}/better-auth/get-session" \
  2>/dev/null)
CODE=$(echo "$RESP" | tail -1)
BODY=$(echo "$RESP" | sed '$d')

# After sign-out, expect 401, null body, or 200 with null/empty user
if [ "$CODE" = "401" ]; then
  echo -e "  ${GREEN}PASS${NC} get-session after sign-out returns 401 (session invalidated)"
  PASS=$((PASS + 1))
elif [ "$BODY" = "null" ] || [ -z "$BODY" ]; then
  echo -e "  ${GREEN}PASS${NC} get-session after sign-out returns null (session invalidated)"
  PASS=$((PASS + 1))
else
  SESSION_USER=$(echo "$BODY" | python3 -c \
    "import sys,json
d=json.load(sys.stdin)
if d is None: print('null')
elif isinstance(d,dict): print(d.get('user') or 'null')
else: print('null')" \
    2>/dev/null || echo "null")
  if [ "$SESSION_USER" = "null" ] || [ "$SESSION_USER" = "None" ]; then
    echo -e "  ${GREEN}PASS${NC} get-session after sign-out returns null session (HTTP ${CODE})"
    PASS=$((PASS + 1))
  else
    echo -e "  ${RED}FAIL${NC} session still active after sign-out — HTTP ${CODE}, user=${SESSION_USER}"
    echo "       body: $(echo "$BODY" | head -c 300)"
    FAIL=$((FAIL + 1))
    FAILURES="${FAILURES}\n  - session invalidated after sign-out (got HTTP ${CODE}, user=${SESSION_USER})"
  fi
fi

echo ""
print_summary
