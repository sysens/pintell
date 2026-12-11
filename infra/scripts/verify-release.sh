#!/usr/bin/env bash
# Proves, through the public path (Cloudflare -> Traefik -> container), that a deploy is
# live and that every component runs the expected commit. Used by deploy.yml, and by hand:
#   API_URL=https://api.example EXPECTED_RELEASE=<sha> bash infra/scripts/verify-release.sh
#
# An app whose image the commit did not change keeps the image, and the release, it was
# built from: API_RELEASE, WORKER_RELEASE, WEB_RELEASE and CONSOLE_RELEASE (printed by
# image-releases.sh) say which; each defaults to EXPECTED_RELEASE.
#
# Each check is retried until TIMEOUT_SECONDS:
#   1. /v1/health/live reports release == API_RELEASE in SAMPLES consecutive answers
#      (Traefik round-robins, so this samples every API replica, not just one);
#   2. /v1/health/ready answers 200 (PostgreSQL, Redis, Permify reachable);
#   3. every worker heartbeat in /v1/health/ready `workers[]` reports WORKER_RELEASE,
#      and together they consume every queue (`queuesWithoutWorker` is 0; the names stay
#      off the public endpoint, the console's System screen lists them). Workers have no
#      public port; this is how the legacy "worker on a stale image for weeks" failure
#      becomes a red deploy;
#   4. WEB_URL and CONSOLE_URL /api/health report WEB_RELEASE and CONSOLE_RELEASE.
# Requires curl and jq. Exit 0 = verified, 1 = timed out, 2 = bad input.
set -euo pipefail

: "${API_URL:?}" "${EXPECTED_RELEASE:?}"
TIMEOUT_SECONDS="${TIMEOUT_SECONDS:-900}"
SAMPLES="${SAMPLES:-6}"
# Set to an empty string to skip the worker check (e.g. a stack with workers scaled to 0).
CHECK_WORKERS="${CHECK_WORKERS-1}"
deadline=$(($(date +%s) + TIMEOUT_SECONDS))

log() { printf '[verify %s] %s\n' "$(date -u +%H:%M:%S)" "$*"; }

API_RELEASE="${API_RELEASE:-$EXPECTED_RELEASE}"
WORKER_RELEASE="${WORKER_RELEASE:-$EXPECTED_RELEASE}"
WEB_RELEASE="${WEB_RELEASE:-$EXPECTED_RELEASE}"
CONSOLE_RELEASE="${CONSOLE_RELEASE:-$EXPECTED_RELEASE}"
for name in EXPECTED_RELEASE API_RELEASE WORKER_RELEASE WEB_RELEASE CONSOLE_RELEASE; do
  if [[ ! "${!name}" =~ ^[0-9a-f]{40}$ ]]; then
    log "$name must be a full 40-character commit SHA"
    exit 2
  fi
done
short="${EXPECTED_RELEASE:0:12}"

# The query string defeats any edge cache even if a Cache-Control header were ignored.
get_json() {
  curl --fail-with-body -sS --max-time 10 -H 'Cache-Control: no-cache' \
    -H 'Accept: application/json' "$1?verify=$(date +%s%N)"
}

# Runs a check until it succeeds or the deadline passes. Checks print what they observed,
# so a timeout reports the last state instead of just "failed".
wait_for() {
  local what="$1" observed=""
  shift
  until observed="$("$@" 2>&1)"; do
    if [ "$(date +%s)" -ge "$deadline" ]; then
      log "TIMEOUT waiting for $what; last observed: ${observed:-nothing}"
      return 1
    fi
    sleep 5
  done
  log "ok  $what: $observed"
}

check_api_release() {
  local i release
  for ((i = 1; i <= SAMPLES; i++)); do
    release="$(get_json "$API_URL/v1/health/live" | jq -r '.release // "<none>"')" \
      || { echo "live endpoint not answering 200"; return 1; }
    [ "$release" = "$API_RELEASE" ] || { echo "sample $i reports ${release:0:12}"; return 1; }
  done
  echo "$SAMPLES/$SAMPLES samples on ${API_RELEASE:0:12}"
}

check_api_ready() {
  local body
  body="$(get_json "$API_URL/v1/health/ready")" \
    || { echo "not ready: $(head -c 300 <<<"$body")"; return 1; }
  jq -c '.checks // .status // "200"' <<<"$body"
}

check_workers() {
  [ -n "$CHECK_WORKERS" ] || { echo "skipped"; return 0; }
  local body stale missing
  body="$(get_json "$API_URL/v1/health/ready")" || { echo "ready endpoint not 200"; return 1; }
  jq -e '.workers | type == "array"' <<<"$body" >/dev/null \
    || { echo "no workers[] in /v1/health/ready (contract: docs/DEPLOYMENT.md)"; return 1; }
  stale="$(jq -r --arg r "$WORKER_RELEASE" '[.workers[] | select(.release != $r)
    | (.release // "none")[0:12]] | join(" ")' <<<"$body")"
  # shortcut: a release from before the count (a rollback target) is not checked for it;
  # drop the default once every deployable release reports `queuesWithoutWorker`.
  missing="$(jq -r '.queuesWithoutWorker // 0' <<<"$body")"
  [ -z "$stale" ] || { echo "workers on another release: $stale"; return 1; }
  # Every worker is on WORKER_RELEASE here, so the count is theirs alone.
  [ "$missing" = "0" ] \
    || { echo "$missing queue(s) without a worker on ${WORKER_RELEASE:0:12}"; return 1; }
  echo "$(jq '.workers | length' <<<"$body") worker(s) on ${WORKER_RELEASE:0:12}"
}

check_frontend() {
  local release
  release="$(get_json "$1/api/health" | jq -r '.release // "<none>"')" \
    || { echo "$1/api/health not answering 200"; return 1; }
  [ "$release" = "$2" ] || { echo "reports ${release:0:12}, expected ${2:0:12}"; return 1; }
  echo "${2:0:12}"
}

log "expecting $short at $API_URL (timeout ${TIMEOUT_SECONDS}s): api ${API_RELEASE:0:12}," \
  "worker ${WORKER_RELEASE:0:12}, web ${WEB_RELEASE:0:12}, console ${CONSOLE_RELEASE:0:12}"
wait_for "api release" check_api_release
wait_for "api ready" check_api_ready
wait_for "workers" check_workers
if [ -n "${WEB_URL:-}" ]; then wait_for "web release" check_frontend "$WEB_URL" "$WEB_RELEASE"; fi
if [ -n "${CONSOLE_URL:-}" ]; then
  wait_for "console release" check_frontend "$CONSOLE_URL" "$CONSOLE_RELEASE"
fi
log "release $short verified"
