#!/usr/bin/env bash
# Run vitest unit tests for forage
# Usage: bash scripts/forage/run-unit-tests.sh [filter]
#
# WARNING: These are mock-based unit tests. They do NOT test against a real
# server. For integration tests against a live server, use test-endpoints.sh:
#   bash scripts/forage/test-endpoints.sh [base_url]
# Examples:
#   bash scripts/forage/run-unit-tests.sh              # run all
#   bash scripts/forage/run-unit-tests.sh entries       # run entries tests only
#   bash scripts/forage/run-unit-tests.sh --reporter=verbose  # verbose output
set -euo pipefail
cd "$(git rev-parse --show-toplevel)/apps/forage"

FILTER="${1:-}"
if [ -n "$FILTER" ]; then
  echo "Running tests matching: ${FILTER}"
  pnpm vitest run "$FILTER" "${@:2}"
else
  echo "Running all server tests..."
  pnpm vitest run
fi
