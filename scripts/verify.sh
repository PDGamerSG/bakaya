#!/usr/bin/env bash
# Run every check CI runs, from a clean checkout, in one command:
#
#   scripts/verify.sh
#   SKIP_DOCKER=1 scripts/verify.sh
#
# Needs Node 22 with corepack (pnpm 10.18), git, and Docker for the last step.
# No API keys are needed: every model step has an offline fallback, and the
# database is embedded Postgres (PGlite) when DATABASE_URL is not set.
set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"
cd "$root"

step() { printf '\n==> %s\n' "$*"; }
pass() { printf 'PASS  %s\n' "$*"; }

step "Install locked dependencies"
corepack enable >/dev/null 2>&1 || true
pnpm install --frozen-lockfile
pass "install"

step "Lint"
pnpm lint
pass "lint"

step "Typecheck"
pnpm exec next typegen
pnpm exec tsc --noEmit
pass "typecheck"

step "Tests"
pnpm test
pass "tests"

step "Ladder benchmark reproduces"
pnpm bench:ladder
git diff --exit-code results/ladder-benchmark.json
pass "results/ladder-benchmark.json unchanged"

step "Production build"
pnpm build
pass "build"

if [ "${SKIP_DOCKER:-0}" != "1" ]; then
  step "Docker image builds and serves /api/health"
  docker build -q -t bakaya:verify .
  docker rm -f bakaya-verify >/dev/null 2>&1 || true
  # docker --env-file keeps inline comments as part of the value, so strip them first.
  envfile="$(mktemp)"
  sed -E 's/[[:space:]]+#.*$//; /^[[:space:]]*#/d; /^[[:space:]]*$/d' .env.example > "$envfile"
  docker run -d --name bakaya-verify --env-file "$envfile" \
    -e SESSION_SECRET="$(openssl rand -hex 32)" \
    -e PAYMENT_WEBHOOK_SECRET="$(openssl rand -hex 32)" \
    -p 8765:3000 bakaya:verify >/dev/null
  trap 'docker rm -f bakaya-verify >/dev/null 2>&1 || true; rm -f "$envfile"' EXIT
  ok=0
  for _ in $(seq 1 60); do
    if curl -sf http://localhost:8765/api/health | grep -q '"db":true'; then ok=1; break; fi
    sleep 2
  done
  [ "$ok" = 1 ] || { docker logs bakaya-verify; exit 1; }
  curl -s http://localhost:8765/api/health; echo
  pass "docker /api/health"
fi

printf '\nAll checks passed.\n'
