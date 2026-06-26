#!/usr/bin/env bash
# Smoke-test all major API endpoints against a running dev server
# Usage: bash scripts/server/test-endpoints.sh [base_url]
# Requires: curl, python3
set -euo pipefail

BASE="${1:-http://localhost:3000}"
PASS=0
FAIL=0
SKIP=0
FAILURES=""

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[0;33m'
NC='\033[0m'

check() {
  local label="$1" expected_code="$2" actual_code="$3" body="$4"
  if [ "$actual_code" = "$expected_code" ]; then
    echo -e "  ${GREEN}PASS${NC} $label (HTTP $actual_code)"
    PASS=$((PASS + 1))
  else
    echo -e "  ${RED}FAIL${NC} $label — expected $expected_code, got $actual_code"
    echo "       body: $(echo "$body" | head -c 200)"
    FAIL=$((FAIL + 1))
    FAILURES="${FAILURES}\n  - ${label} (expected ${expected_code}, got ${actual_code})"
  fi
}

echo "=== Server smoke test — ${BASE} ==="
echo ""

# ------------------------------------------------------------------
# 1. Health check
# ------------------------------------------------------------------
echo "[Health]"
RESP=$(curl -s -w "\n%{http_code}" "${BASE}/health" 2>&1)
CODE=$(echo "$RESP" | tail -1)
BODY=$(echo "$RESP" | sed '$d')
check "GET /health" 200 "$CODE" "$BODY"
echo ""

# ------------------------------------------------------------------
# 2. Unauthenticated endpoints
# ------------------------------------------------------------------
echo "[Public endpoints (no auth)]"

RESP=$(curl -s -w "\n%{http_code}" "${BASE}/v1/trending/feeds" 2>&1)
CODE=$(echo "$RESP" | tail -1); BODY=$(echo "$RESP" | sed '$d')
check "GET /v1/trending/feeds" 200 "$CODE" "$BODY"

RESP=$(curl -s -w "\n%{http_code}" -X POST "${BASE}/v1/discover" -H "Content-Type: application/json" -d '{"keyword":"test"}' 2>&1)
CODE=$(echo "$RESP" | tail -1); BODY=$(echo "$RESP" | sed '$d')
check "POST /v1/discover (keyword)" 200 "$CODE" "$BODY"

RESP=$(curl -s -w "\n%{http_code}" "${BASE}/v1/feeds" 2>&1)
CODE=$(echo "$RESP" | tail -1); BODY=$(echo "$RESP" | sed '$d')
check "GET /v1/feeds (no auth → 401)" 401 "$CODE" "$BODY"
echo ""

# ------------------------------------------------------------------
# 3. Auth: sign-up + sign-in
# ------------------------------------------------------------------
echo "[Auth]"
TS=$(date +%s)
EMAIL="smoketest-${TS}@test.local"

RESP=$(curl -s -w "\n%{http_code}" -X POST "${BASE}/better-auth/sign-up/email" \
  -H "Content-Type: application/json" \
  -d "{\"name\":\"smoke\",\"email\":\"${EMAIL}\",\"password\":\"SmokeTest123!\"}" 2>&1)
CODE=$(echo "$RESP" | tail -1); BODY=$(echo "$RESP" | sed '$d')
check "POST /better-auth/sign-up/email" 200 "$CODE" "$BODY"

# Sign in and capture session cookie
COOKIE_JAR=$(mktemp)
RESP=$(curl -s -w "\n%{http_code}" -c "$COOKIE_JAR" -X POST "${BASE}/better-auth/sign-in/email" \
  -H "Content-Type: application/json" \
  -d "{\"email\":\"${EMAIL}\",\"password\":\"SmokeTest123!\"}" 2>&1)
CODE=$(echo "$RESP" | tail -1); BODY=$(echo "$RESP" | sed '$d')
check "POST /better-auth/sign-in/email" 200 "$CODE" "$BODY"

# Extract session token from response for Bearer auth fallback
TOKEN=$(echo "$BODY" | python3 -c "import sys,json; print(json.load(sys.stdin).get('token',''))" 2>/dev/null || echo "")

# Try cookie-based session first
RESP=$(curl -s -w "\n%{http_code}" -b "$COOKIE_JAR" "${BASE}/better-auth/get-session" 2>&1)
CODE=$(echo "$RESP" | tail -1); BODY=$(echo "$RESP" | sed '$d')
COOKIE_WORKS=false
if [ "$CODE" = "200" ] && echo "$BODY" | python3 -c "import sys,json; d=json.load(sys.stdin); assert d.get('user',{}).get('email')" 2>/dev/null; then
  COOKIE_WORKS=true
  AUTH_HEADER="-b $COOKIE_JAR"
  echo -e "  ${GREEN}INFO${NC} Cookie-based auth works"
else
  AUTH_HEADER="-H 'Authorization: Bearer ${TOKEN}'"
  echo -e "  ${YELLOW}INFO${NC} Cookie auth failed, will try Bearer token"
fi
echo ""

# ------------------------------------------------------------------
# 4. Authenticated endpoints (cookie or bearer)
# ------------------------------------------------------------------
echo "[Authenticated endpoints]"

auth_curl() {
  if [ "$COOKIE_WORKS" = "true" ]; then
    curl -s -w "\n%{http_code}" -b "$COOKIE_JAR" "$@" 2>&1
  else
    curl -s -w "\n%{http_code}" -H "Authorization: Bearer ${TOKEN}" "$@" 2>&1
  fi
}

# GET endpoints that return lists
for ENDPOINT in \
  "GET /v1/subscriptions:200" \
  "GET /v1/categories:200" \
  "GET /v1/collections:200" \
  "GET /v1/inboxes/list:200" \
  "GET /v1/messaging/tokens:200" \
  "GET /v1/settings:200" \
; do
  ROUTE=$(echo "$ENDPOINT" | cut -d: -f1)
  EXPECTED=$(echo "$ENDPOINT" | cut -d: -f2)
  METHOD=$(echo "$ROUTE" | awk '{print $1}')
  EP_PATH=$(echo "$ROUTE" | awk '{print $2}')
  RESP=$(auth_curl -X "$METHOD" "${BASE}${EP_PATH}")
  CODE=$(echo "$RESP" | tail -1); BODY=$(echo "$RESP" | sed '$d')
  check "$ROUTE" "$EXPECTED" "$CODE" "$BODY"
done

# POST /v1/entries (timeline) — empty is valid
RESP=$(auth_curl -X POST "${BASE}/v1/entries" -H "Content-Type: application/json" -d '{}')
CODE=$(echo "$RESP" | tail -1); BODY=$(echo "$RESP" | sed '$d')
check "POST /v1/entries (timeline)" 200 "$CODE" "$BODY"

# POST /v1/reads (mark read)
RESP=$(auth_curl -X POST "${BASE}/v1/reads" -H "Content-Type: application/json" -d '{"entryId":"nonexistent"}')
CODE=$(echo "$RESP" | tail -1); BODY=$(echo "$RESP" | sed '$d')
# Might be 200 or 400 depending on validation — just check it doesn't 500
if [ "$CODE" -lt 500 ] 2>/dev/null; then
  echo -e "  ${GREEN}PASS${NC} POST /v1/reads (HTTP $CODE, no 5xx)"
  PASS=$((PASS + 1))
else
  echo -e "  ${RED}FAIL${NC} POST /v1/reads — got $CODE"
  FAIL=$((FAIL + 1))
  FAILURES="${FAILURES}\n  - POST /v1/reads (got ${CODE})"
fi

# POST /v1/inboxes (create)
RESP=$(auth_curl -X POST "${BASE}/v1/inboxes" -H "Content-Type: application/json" -d "{\"handle\":\"smoke-${TS}\"}")
CODE=$(echo "$RESP" | tail -1); BODY=$(echo "$RESP" | sed '$d')
check "POST /v1/inboxes (create)" 200 "$CODE" "$BODY"

# DELETE /v1/inboxes (cleanup)
RESP=$(auth_curl -X DELETE "${BASE}/v1/inboxes" -H "Content-Type: application/json" -d "{\"handle\":\"smoke-${TS}\"}")
CODE=$(echo "$RESP" | tail -1); BODY=$(echo "$RESP" | sed '$d')
check "DELETE /v1/inboxes (cleanup)" 200 "$CODE" "$BODY"

# POST /v1/messaging/token
RESP=$(auth_curl -X POST "${BASE}/v1/messaging/token" -H "Content-Type: application/json" -d '{"token":"smoke-test-token","channel":"web"}')
CODE=$(echo "$RESP" | tail -1); BODY=$(echo "$RESP" | sed '$d')
check "POST /v1/messaging/token" 200 "$CODE" "$BODY"
echo ""

# ------------------------------------------------------------------
# 5. Upload (multipart)
# ------------------------------------------------------------------
echo "[Upload]"
# Create a tiny 1x1 PNG for avatar test
TINY_PNG=$(mktemp /tmp/smoke-avatar-XXXXX.png)
printf '\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01\x08\x02\x00\x00\x00\x90wS\xde\x00\x00\x00\x0cIDATx\x9cc\xf8\x0f\x00\x00\x01\x01\x00\x05\x18\xd8N\x00\x00\x00\x00IEND\xaeB`\x82' > "$TINY_PNG"
RESP=$(auth_curl -X POST "${BASE}/v1/upload/avatar" -F "file=@${TINY_PNG};type=image/png")
CODE=$(echo "$RESP" | tail -1); BODY=$(echo "$RESP" | sed '$d')
check "POST /v1/upload/avatar" 200 "$CODE" "$BODY"
rm -f "$TINY_PNG"
echo ""

# ------------------------------------------------------------------
# Summary
# ------------------------------------------------------------------
echo "=========================================="
echo -e "Results: ${GREEN}${PASS} passed${NC}, ${RED}${FAIL} failed${NC}, ${YELLOW}${SKIP} skipped${NC}"
if [ "$FAIL" -gt 0 ]; then
  echo -e "\nFailures:${FAILURES}"
fi
echo "=========================================="

rm -f "$COOKIE_JAR"
exit "$FAIL"
