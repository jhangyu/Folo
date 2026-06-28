#!/usr/bin/env bash
# Integration test orchestrator — runs all server test suites against a live server.
# Usage: bash scripts/forage/test-endpoints.sh [base_url]
# Requires: curl, python3, a running server (starts with: pnpm --filter forage dev)
set -euo pipefail

DIR="$(dirname "$0")"
source "${DIR}/test-lib.sh"

BASE="${1:-http://localhost:3000}"
require_server "$BASE"

echo ""
echo "=== Integration Test Suite — ${BASE} ==="

# Set up auth ONCE to avoid rate limiting on repeated sign-up/sign-in
auth_setup "$BASE"
export COOKIE_JAR AUTH_EMAIL AUTH_COOKIE_WORKS

TOTAL_FAIL=0

run_suite() {
  local script="$1"
  local rc=0
  echo ""
  COOKIE_JAR="$COOKIE_JAR" AUTH_EMAIL="${AUTH_EMAIL:-}" AUTH_COOKIE_WORKS="${AUTH_COOKIE_WORKS:-}" \
    bash "${DIR}/${script}" "$BASE" || rc=$?
  TOTAL_FAIL=$((TOTAL_FAIL + rc))
}

run_suite "test-public.sh"
run_suite "test-auth.sh"
run_suite "test-crud-1.sh"
run_suite "test-crud-2.sh"

echo ""
echo "=========================================="
if [ "$TOTAL_FAIL" -eq 0 ]; then
  echo -e "${GREEN}ALL SUITES PASSED${NC}"
else
  echo -e "${RED}TOTAL FAILURES: ${TOTAL_FAIL}${NC}"
fi
echo "=========================================="

exit "$TOTAL_FAIL"
