#!/usr/bin/env bash
# ---
# file_summary: "Folo 統一建置與發佈腳本"
# usage: "bash scripts/build.sh <command> [args]"
# commands:
#   - name: install
#     description: "執行 pnpm install"
#   - name: check-lockfile
#     description: "驗證 pnpm-lock.yaml 與 package.json 同步"
#   - name: packages
#     description: "建置所有 packages (turbo filter ./packages/**/*)"
#   - name: folo
#     description: "建置 Folo web frontend (turbo Folo#build:web)"
#   - name: forage
#     description: "建置 Forage API server (tsc --noEmit)"
#   - name: forage-bundle
#     description: "建置 Forage esbuild bundle (forage.bundle.js)"
#   - name: typecheck
#     description: "執行 turbo typecheck"
#   - name: lint
#     description: "執行 lint"
#   - name: test
#     description: "執行所有測試 (CI=1 pnpm --recursive run test)"
#   - name: docker
#     description: "建置所有 Docker images (forage + folo)"
#   - name: docker-forage
#     description: "僅建置 Docker image: forage"
#   - name: docker-folo
#     description: "僅建置 Docker image: folo"
#   - name: docker-clean
#     description: "清除 Docker build cache"
#   - name: docker-dev
#     description: "啟動 Docker dev 環境 (docker-compose-dev.yml)"
#   - name: release
#     description: "Build → integration test → push to Docker Hub"
#     args:
#       - name: VERSION
#         required: false
#         format: "X.Y.Z (semver)"
#         description: "指定發佈版本號；省略則使用 package.json 中的版本"
#         example: "bash scripts/build.sh release 1.2.3"
#       - name: "--no-push"
#         required: false
#         description: "僅建置與測試，不推送至 Docker Hub"
#         example: "bash scripts/build.sh release 1.2.3 --no-push"
#   - name: all
#     description: "完整 pipeline: install → packages → typecheck → folo → forage"
# env:
#   - name: DOCKER_NO_CACHE
#     description: "設為 1 時，docker build 加上 --no-cache"
#   - name: DOCKER_USERNAME
#     description: "Docker Hub 帳號 (release push 用，可省略使用既有 login session)"
#   - name: DOCKER_PASSWORD
#     description: "Docker Hub 密碼"
# examples:
#   - "bash scripts/build.sh typecheck          # 僅跑型別檢查"
#   - "bash scripts/build.sh release 0.5.0      # 以 0.5.0 建置、測試、推送"
#   - "bash scripts/build.sh release --no-push  # 用目前版本建置測試但不推送"
# ---
set -euo pipefail

# Detect repo root
if [[ -n "${CLAUDE_PROJECT_DIR:-}" ]]; then
  REPO_ROOT="$CLAUDE_PROJECT_DIR"
else
  REPO_ROOT="$(git rev-parse --show-toplevel)"
fi

cd "$REPO_ROOT"

log() {
  echo "[build.sh] $*"
}

die() {
  log "ERROR: $*" >&2
  exit 1
}

check_node_modules() {
  if [[ ! -d node_modules ]]; then
    log "node_modules not found, running pnpm install first..."
    pnpm install
  fi
}

cmd_install() {
  log "Running pnpm install..."
  pnpm install
}

cmd_packages() {
  check_node_modules
  log "Building packages..."
  pnpm exec turbo run build --filter="./packages/**/*"
}

cmd_folo() {
  check_node_modules
  log "Building Folo (web frontend)..."
  pnpm exec turbo run Folo#build:web
}

cmd_forage() {
  check_node_modules
  log "Building Forage (API server)..."
  cd apps/forage && pnpm build
}

cmd_forage_bundle() {
  check_node_modules
  log "Building Forage esbuild bundle..."
  cd apps/forage && node esbuild.config.mjs
}

cmd_typecheck() {
  check_node_modules
  log "Running typecheck..."
  pnpm exec turbo typecheck
}

cmd_lint() {
  check_node_modules
  log "Running lint..."
  pnpm run lint
}

cmd_test() {
  check_node_modules
  log "Running tests..."
  CI=1 pnpm --recursive run test
}

cmd_check_lockfile() {
  log "Checking pnpm-lock.yaml is up to date..."
  if ! pnpm install --frozen-lockfile --ignore-scripts 2>/dev/null; then
    log "ERROR: pnpm-lock.yaml is out of sync with package.json files."
    log "Run 'pnpm install' and commit the updated lockfile before building Docker images."
    exit 1
  fi
  log "Lockfile OK."
}

cmd_docker() {
  cmd_check_lockfile
  log "Building Docker images (forage + folo)..."
  docker compose build ${DOCKER_NO_CACHE:+--no-cache} forage folo
}

cmd_docker_forage() {
  cmd_check_lockfile
  log "Building Docker image: forage (API server)..."
  docker compose build ${DOCKER_NO_CACHE:+--no-cache} forage
}

cmd_docker_folo() {
  cmd_check_lockfile
  log "Building Docker image: folo (web frontend)..."
  docker compose build ${DOCKER_NO_CACHE:+--no-cache} folo
}

cmd_docker_clean() {
  log "Pruning Docker build cache..."
  docker builder prune -af
  log "Cache cleared."
}

cmd_docker_dev() {
  log "Starting Docker dev environment..."
  docker compose -f docker-compose-dev.yml up -d
}

COMPOSE_TEST_FILE="${REPO_ROOT}/docker-compose.test.yml"
IMAGE_FORAGE_REPO="jhangyu/forage"
IMAGE_FOLO_REPO="jhangyu/folo"

release_teardown() {
  log "Tearing down test stack..."
  docker compose -f "${COMPOSE_TEST_FILE}" down --volumes --timeout 10 2>/dev/null || true
}

cmd_release() {
  # Parse args
  local NO_PUSH=false
  local VERSION_ARG=""
  for arg in "$@"; do
    if [[ "${arg}" == "--no-push" ]]; then
      NO_PUSH=true
    elif [[ "${arg}" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]]; then
      VERSION_ARG="${arg}"
    fi
  done

  # Preflight
  for tool in docker curl; do
    command -v "$tool" &>/dev/null || die "'$tool' not found in PATH"
  done

  # Version
  local CURRENT_VERSION
  CURRENT_VERSION=$(grep '"version"' "$REPO_ROOT/package.json" \
    | sed 's/.*"version": *"\([^"]*\)".*/\1/' | head -1)

  local VERSION
  if [[ -n "${VERSION_ARG}" ]]; then
    VERSION="${VERSION_ARG}"
    if [[ "${VERSION}" != "${CURRENT_VERSION}" ]]; then
      log "Updating version: ${CURRENT_VERSION} → ${VERSION}"
      sed -i '' "s/\"version\": \"${CURRENT_VERSION}\"/\"version\": \"${VERSION}\"/" \
        "$REPO_ROOT/package.json"
    fi
  else
    VERSION="${CURRENT_VERSION}"
    log "Using version from package.json: ${VERSION}"
  fi

  local IMAGE_FORAGE="${IMAGE_FORAGE_REPO}:${VERSION}"
  local IMAGE_FOLO="${IMAGE_FOLO_REPO}:${VERSION}"

  # Banner
  echo ""
  echo "╔══════════════════════════════════════════╗"
  echo "║         Folo Release Pipeline            ║"
  echo "╚══════════════════════════════════════════╝"
  echo "  Version : ${VERSION}"
  echo "  Images  : ${IMAGE_FORAGE}, ${IMAGE_FOLO}"
  echo "  Date    : $(date '+%Y-%m-%d %H:%M:%S')"
  [[ "${NO_PUSH}" == true ]] && echo "  Mode    : --no-push (test only)"
  echo ""

  # Log directory
  mkdir -p "${REPO_ROOT}/log"
  local RELEASE_LOG="${REPO_ROOT}/log/release.log"

  # Stage 1: Build
  log "[1/3] Building Docker images..."
  cmd_check_lockfile

  {
    echo "=== BUILD START $(date) ==="
    echo "Version: ${VERSION}"
    echo ""
  } > "${RELEASE_LOG}"

  if docker compose build \
      --build-arg "APP_VERSION=${VERSION}" \
      ${DOCKER_NO_CACHE:+--no-cache} \
      forage folo \
      2>&1 | tee -a "${RELEASE_LOG}"; then
    log "[1/3] Build succeeded."
  else
    die "[1/3] Build failed — see ${RELEASE_LOG}"
  fi

  # Tag versioned images (compose builds as :latest per docker-compose.yml)
  docker tag "${IMAGE_FORAGE_REPO}:latest" "${IMAGE_FORAGE}"
  docker tag "${IMAGE_FOLO_REPO}:latest" "${IMAGE_FOLO}"
  log "[1/3] Tagged: ${IMAGE_FORAGE}, ${IMAGE_FOLO}"

  # Stage 2: Integration test
  log "[2/3] Starting test stack..."

  docker compose -f "${COMPOSE_TEST_FILE}" down --volumes --timeout 10 2>/dev/null || true
  trap release_teardown EXIT

  export IMAGE_TAG="${VERSION}"
  if ! docker compose -f "${COMPOSE_TEST_FILE}" up -d --wait 2>&1 | tee -a "${RELEASE_LOG}"; then
    echo "" >> "${RELEASE_LOG}"
    echo "=== COMPOSE LOGS ===" >> "${RELEASE_LOG}"
    docker compose -f "${COMPOSE_TEST_FILE}" logs 2>&1 >> "${RELEASE_LOG}" || true
    die "[2/3] Test stack failed to become healthy — see ${RELEASE_LOG}"
  fi

  # Verify health endpoints
  local FORAGE_HEALTH
  FORAGE_HEALTH=$(curl -sf http://localhost:13000/health 2>&1 || true)
  if [[ -z "${FORAGE_HEALTH}" ]]; then
    docker compose -f "${COMPOSE_TEST_FILE}" logs forage 2>&1 >> "${RELEASE_LOG}" || true
    die "[2/3] forage /health returned nothing — see ${RELEASE_LOG}"
  fi
  log "[2/3] forage health: ${FORAGE_HEALTH}"

  local FOLO_HEALTH
  FOLO_HEALTH=$(curl -sf -o /dev/null -w "%{http_code}" http://localhost:12234/ 2>&1 || true)
  if [[ "${FOLO_HEALTH}" != "200" ]]; then
    docker compose -f "${COMPOSE_TEST_FILE}" logs folo 2>&1 >> "${RELEASE_LOG}" || true
    die "[2/3] folo / returned HTTP ${FOLO_HEALTH} — see ${RELEASE_LOG}"
  fi
  log "[2/3] folo health: HTTP ${FOLO_HEALTH}"

  log "[2/3] Integration test passed."

  # Stage 3: Push
  if [[ "${NO_PUSH}" == true ]]; then
    log "[3/3] Skipped (--no-push)."
    log "Done."
    return 0
  fi

  log "[3/3] Pushing to Docker Hub..."

  if [[ -n "${DOCKER_USERNAME:-}" && -n "${DOCKER_PASSWORD:-}" ]]; then
    echo "${DOCKER_PASSWORD}" | docker login -u "${DOCKER_USERNAME}" --password-stdin \
      || die "Docker login failed"
  else
    log "  DOCKER_USERNAME/DOCKER_PASSWORD not set — using existing docker login session"
  fi

  docker push "${IMAGE_FORAGE}" || die "Push failed: ${IMAGE_FORAGE}"
  docker push "${IMAGE_FORAGE_REPO}:latest" || die "Push failed: ${IMAGE_FORAGE_REPO}:latest"
  docker push "${IMAGE_FOLO}" || die "Push failed: ${IMAGE_FOLO}"
  docker push "${IMAGE_FOLO_REPO}:latest" || die "Push failed: ${IMAGE_FOLO_REPO}:latest"

  echo ""
  log "╔══════════════════════════════════════════╗"
  log "║           Release complete               ║"
  log "╚══════════════════════════════════════════╝"
  log "  Pushed: ${IMAGE_FORAGE}"
  log "  Pushed: ${IMAGE_FOLO}"
  log "  Pushed: ${IMAGE_FORAGE_REPO}:latest"
  log "  Pushed: ${IMAGE_FOLO_REPO}:latest"
}

cmd_all() {
  log "Running full pipeline: install → packages → typecheck → folo → forage"
  cmd_install
  cmd_packages
  cmd_typecheck
  cmd_folo
  cmd_forage
  log "Full pipeline complete."
}

usage() {
  cat <<EOF
Usage: $(basename "$0") <command>

Commands:
  install         Run pnpm install
  check-lockfile  Verify pnpm-lock.yaml is in sync with package.json
  packages        Build all packages (turbo filter ./packages/**/*)
  folo            Build Folo web frontend (turbo Folo#build:web)
  forage          Build Forage API server (tsc --noEmit)
  forage-bundle   Build Forage esbuild bundle (forage.bundle.js)
  typecheck       Run turbo typecheck
  lint            Run lint
  test            Run all tests (CI=1)
  docker          Build all Docker images (forage + folo)
  docker-forage   Build Docker image: forage only
  docker-folo     Build Docker image: folo only
  docker-clean    Prune all Docker build cache
  docker-dev      Start Docker dev environment (docker-compose-dev.yml)
  release         Build → integration test → push to Docker Hub
                  Usage: release [VERSION] [--no-push]

Environment variables:
  DOCKER_NO_CACHE=1  Force --no-cache on docker build commands
  all             Full pipeline: install → packages → typecheck → folo → forage
  help            Show this help message
EOF
}

COMMAND="${1:-help}"

case "$COMMAND" in
  install)        cmd_install ;;
  check-lockfile) cmd_check_lockfile ;;
  packages)       cmd_packages ;;
  folo)           cmd_folo ;;
  forage)         cmd_forage ;;
  forage-bundle)  cmd_forage_bundle ;;
  typecheck)      cmd_typecheck ;;
  lint)           cmd_lint ;;
  test)           cmd_test ;;
  docker)         cmd_docker ;;
  docker-forage)  cmd_docker_forage ;;
  docker-folo)    cmd_docker_folo ;;
  docker-clean)   cmd_docker_clean ;;
  docker-dev)     cmd_docker_dev ;;
  release)        shift; cmd_release "$@" ;;
  all)            cmd_all ;;
  help|*)         usage ;;
esac
