#!/usr/bin/env bash
set -euo pipefail

# Upstream diff monitoring for Folo self-hosted fork
# Usage: ./scripts/check-upstream-diff.sh [--ci]
# Checks diff against origin/main for key directories and exits non-zero if thresholds exceeded.

UPSTREAM="origin/main"
CI_MODE=false

# Parse arguments
while [[ $# -gt 0 ]]; do
  case "$1" in
    --ci)
      CI_MODE=true
      shift
      ;;
    *)
      echo "Unknown option: $1"
      exit 1
      ;;
  esac
done

# Thresholds: directory max_files max_lines
declare -a CHECKS=(
  "apps/ssr/:3:30"
  "apps/desktop/:8:200"
  "packages/:5:100"
)

# Print table header
printf "%-25s %6s %7s %7s %7s  %s\n" "Directory" "Files" "Lines" "Max-F" "Max-L" "Status"
printf "%s\n" "--------------------------------------------------------------------------------------------"

EXIT_CODE=0
FAILED_DIRS=()

# Process each directory check
for check in "${CHECKS[@]}"; do
  IFS=':' read -r dir max_files max_lines <<< "$check"

  # Get modified files count (excluding new files and Dockerfile)
  files_count=$(git diff --diff-filter=M "$UPSTREAM" -- "$dir" 2>/dev/null | \
    grep -E "^diff --git" | \
    grep -v "Dockerfile" | \
    wc -l)

  # Get total lines changed (insertions + deletions)
  diff_output=$(git diff "$UPSTREAM" -- "$dir" 2>/dev/null | \
    grep -E "^\+\+\+|^---|^[+-]" | tail -1)

  # Parse the summary line to extract insertions and deletions
  # Format: "N files changed, M insertions(+), K deletions(-)"
  summary=$(git diff --stat "$UPSTREAM" -- "$dir" 2>/dev/null | tail -1)

  # Extract insertions and deletions from summary
  insertions=0
  deletions=0

  if [[ $summary =~ ([0-9]+)\ insertion ]]; then
    insertions="${BASH_REMATCH[1]}"
  fi

  if [[ $summary =~ ([0-9]+)\ deletion ]]; then
    deletions="${BASH_REMATCH[1]}"
  fi

  total_lines=$((insertions + deletions))

  # Determine status
  status="PASS"
  if [[ $files_count -gt $max_files ]] || [[ $total_lines -gt $max_lines ]]; then
    status="FAIL"
    EXIT_CODE=1
    FAILED_DIRS+=("$dir")
  fi

  # Print row
  printf "%-25s %6d %7d %7d %7d  %s\n" "$dir" "$files_count" "$total_lines" "$max_files" "$max_lines" "$status"

  # Add GitHub Actions annotations if in CI mode
  if [[ "$CI_MODE" == "true" ]] && [[ "$status" == "FAIL" ]]; then
    if [[ $files_count -gt $max_files ]]; then
      echo "::error::Directory $dir: $files_count modified files exceeds maximum of $max_files"
    fi
    if [[ $total_lines -gt $max_lines ]]; then
      echo "::error::Directory $dir: $total_lines lines changed exceeds maximum of $max_lines"
    fi
  fi
done

printf "%s\n" "--------------------------------------------------------------------------------------------"

# Exit with appropriate code
if [[ $EXIT_CODE -ne 0 ]]; then
  if [[ "$CI_MODE" == "true" ]]; then
    echo "::error::Upstream diff thresholds exceeded for: ${FAILED_DIRS[*]}"
  fi
  exit 1
fi

exit 0
