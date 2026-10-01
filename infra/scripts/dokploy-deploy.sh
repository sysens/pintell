#!/usr/bin/env bash
# Queues a Dokploy compose deployment and waits for Dokploy to finish it:
#   DOKPLOY_URL=… DOKPLOY_API_KEY=… DOKPLOY_COMPOSE_ID=… dokploy-deploy.sh "<title>"
# API (Dokploy v0.30): POST /api/compose.deploy {composeId,title}; GET /api/compose.one
# returns composeStatus idle|running|done|error. Auth header: x-api-key.
#
# Dokploy's "done" only means `docker compose up` returned. Whether the new release is
# actually serving is verify-release.sh's job, and that check is authoritative.
#
# compose.one also returns the stack's environment, secrets included, so its responses are
# parsed with jq and never printed.
set -euo pipefail

: "${DOKPLOY_URL:?}" "${DOKPLOY_API_KEY:?}" "${DOKPLOY_COMPOSE_ID:?}"
title="${1:-Deploy from CI}"
DEPLOY_TIMEOUT_SECONDS="${DEPLOY_TIMEOUT_SECONDS:-1200}"
base="${DOKPLOY_URL%/}/api"

log() { printf '[dokploy %s] %s\n' "$(date -u +%H:%M:%S)" "$*"; }

status() {
  curl -fsS --max-time 20 -H "x-api-key: $DOKPLOY_API_KEY" \
    --get --data-urlencode "composeId=$DOKPLOY_COMPOSE_ID" "$base/compose.one" \
    | jq -r '.composeStatus // "unknown"'
}

body="$(jq -n --arg id "$DOKPLOY_COMPOSE_ID" --arg title "$title" \
  '{composeId: $id, title: $title, description: "Triggered by GitHub Actions"}')"
# The deploy response carries no secrets; show it on failure (bad key, wrong compose id).
if ! response="$(curl --fail-with-body -sS --max-time 30 -X POST "$base/compose.deploy" \
  -H "x-api-key: $DOKPLOY_API_KEY" -H 'Content-Type: application/json' --data "$body")"; then
  log "deploy request rejected: ${response:-no response}"
  exit 1
fi
log "queued: $title"

deadline=$(($(date +%s) + DEPLOY_TIMEOUT_SECONDS))
# A queued job may not have started yet, and the status still says "done" from the last
# deploy. Wait up to two minutes to see it running; if it never is (a very fast deploy),
# fall through and let the release readback decide.
started_by=$(($(date +%s) + 120))
while [ "$(status)" != running ]; do
  if [ "$(date +%s)" -ge "$started_by" ]; then
    log "never observed 'running'; relying on the release readback"
    exit 0
  fi
  sleep 3
done
log "running"

while :; do
  # A transient API error is not a failed deploy; the deadline bounds how long it may last.
  current="$(status)" || current="unreachable"
  case "$current" in
    done) log "Dokploy reports done"; exit 0 ;;
    error) log "Dokploy reports error: open the deployment log in Dokploy"; exit 1 ;;
  esac
  if [ "$(date +%s)" -ge "$deadline" ]; then
    log "still '$current' after ${DEPLOY_TIMEOUT_SECONDS}s"
    exit 1
  fi
  sleep 10
done
