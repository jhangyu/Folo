#!/usr/bin/env bash
# Test public (unauthenticated) endpoints
set -euo pipefail
source "$(dirname "$0")/test-lib.sh"

BASE="${1:-http://localhost:3000}"
require_server "$BASE"

echo "=== Public Endpoint Tests — ${BASE} ==="
echo ""

# ─────────────────────────────────────────────────────────────────────────────
# 1. GET /health → 200, validate .status = "ok"
# ─────────────────────────────────────────────────────────────────────────────
RESP=$(curl -s -w "\n%{http_code}" --max-time 10 "${BASE}/health" 2>/dev/null)
CODE=$(echo "$RESP" | tail -1)
BODY=$(echo "$RESP" | sed '$d')
check "GET /health" 200 "$CODE" "$BODY"
check_json_field "health status" "$BODY" ".status" "ok"

echo ""

# ─────────────────────────────────────────────────────────────────────────────
# 2. GET /trending/feeds → 200, validate array response
# ─────────────────────────────────────────────────────────────────────────────
RESP=$(curl -s -w "\n%{http_code}" --max-time 15 "${BASE}/trending/feeds" 2>/dev/null)
CODE=$(echo "$RESP" | tail -1)
BODY=$(echo "$RESP" | sed '$d')
check "GET /trending/feeds" 200 "$CODE" "$BODY"
if [ "$CODE" = "200" ]; then
  IS_ARRAY=$(echo "$BODY" | python3 -c \
    "import sys,json; d=json.load(sys.stdin); print('true' if isinstance(d,list) else 'false')" \
    2>/dev/null || echo "false")
  if [ "$IS_ARRAY" = "true" ]; then
    echo -e "  ${GREEN}PASS${NC} GET /trending/feeds — response is array"
    PASS=$((PASS + 1))
  else
    echo -e "  ${RED}FAIL${NC} GET /trending/feeds — expected array response, got: $(echo "$BODY" | head -c 200)"
    FAIL=$((FAIL + 1))
    FAILURES="${FAILURES}\n  - GET /trending/feeds (expected array response)"
  fi
fi

echo ""

# ─────────────────────────────────────────────────────────────────────────────
# 3. POST /discover with {"keyword":"test"} → 200
# ─────────────────────────────────────────────────────────────────────────────
RESP=$(curl -s -w "\n%{http_code}" --max-time 15 \
  -X POST "${BASE}/discover" \
  -H "Content-Type: application/json" \
  -d '{"keyword":"test"}' \
  2>/dev/null)
CODE=$(echo "$RESP" | tail -1)
BODY=$(echo "$RESP" | sed '$d')
check "POST /discover" 200 "$CODE" "$BODY"

echo ""

# ─────────────────────────────────────────────────────────────────────────────
# 4. POST /entries/preview with {"id":"nonexistent"} → no 5xx
# ─────────────────────────────────────────────────────────────────────────────
RESP=$(curl -s -w "\n%{http_code}" --max-time 15 \
  -X POST "${BASE}/entries/preview" \
  -H "Content-Type: application/json" \
  -d '{"id":"nonexistent"}' \
  2>/dev/null)
CODE=$(echo "$RESP" | tail -1)
BODY=$(echo "$RESP" | sed '$d')
check_no_5xx "POST /entries/preview (nonexistent id)" "$CODE"

echo ""

# ─────────────────────────────────────────────────────────────────────────────
# 5. GET /feeds (no auth) → 401 (auth enforced)
# ─────────────────────────────────────────────────────────────────────────────
RESP=$(curl -s -w "\n%{http_code}" --max-time 10 "${BASE}/feeds" 2>/dev/null)
CODE=$(echo "$RESP" | tail -1)
BODY=$(echo "$RESP" | sed '$d')
check "GET /feeds (no auth → 401)" 401 "$CODE" "$BODY"

echo ""

# ─────────────────────────────────────────────────────────────────────────────
# 6. RSSHub endpoints (require RSSHUB_API_URL)
# ─────────────────────────────────────────────────────────────────────────────
if [ -n "${RSSHUB_API_URL:-}" ]; then
  RESP=$(curl -s -w "\n%{http_code}" --max-time 15 "${BASE}/discover/rsshub?namespace=bilibili" 2>/dev/null)
  CODE=$(echo "$RESP" | tail -1)
  check_no_5xx "GET /discover/rsshub" "$CODE"

  RESP=$(curl -s -w "\n%{http_code}" --max-time 15 "${BASE}/discover/rsshub-route?namespace=bilibili&route=/user/video/:uid" 2>/dev/null)
  CODE=$(echo "$RESP" | tail -1)
  check_no_5xx "GET /discover/rsshub-route" "$CODE"

  RESP=$(curl -s -w "\n%{http_code}" --max-time 15 "${BASE}/discover/rsshub-analytics" 2>/dev/null)
  CODE=$(echo "$RESP" | tail -1)
  check_no_5xx "GET /discover/rsshub-analytics" "$CODE"
else
  echo -e "  ${YELLOW}SKIP${NC} RSSHub endpoints (RSSHUB_API_URL not set)"
  SKIP=$((SKIP + 3))
fi

echo ""

print_summary
