#!/usr/bin/env bash
# Starts a freshly built image once, before it is published, so an image that cannot start
# (a package the production install left out, a missing build output, a broken entrypoint)
# fails CI instead of the deploy:
#   boot-image.sh <api|worker|web|console> <image> <expected-release>
# A front end starts for real and must pass its own HEALTHCHECK, answering with the expected
# release. The API and the worker need PostgreSQL, Redis and Permify to start, so instead
# their whole module graph is loaded inside the image, which is where a missing package or
# file shows. Every image must carry the expected release (RELEASE, from GIT_SHA).
set -euo pipefail

app="${1:?usage: boot-image.sh <api|worker|web|console> <image> <expected-release>}"
image="${2:?image required}"
expected="${3:?expected release required}"
BOOT_TIMEOUT_SECONDS="${BOOT_TIMEOUT_SECONDS:-180}"

log() { printf '[boot %s] %s\n' "$app" "$*"; }
fail() {
  log "FAILED: $*"
  exit 1
}

release="$(docker run --rm --entrypoint printenv "$image" RELEASE || true)"
[ "$release" = "$expected" ] || fail "image carries release '${release:-none}', expected ${expected:0:12}"

case "$app" in
  web | console)
    name="boot-$app-$$"
    trap 'docker rm -f "$name" >/dev/null 2>&1 || true' EXIT
    # Placeholders only: /api/health answers outside Clerk and never calls the API.
    docker run -d --name "$name" -e CLERK_SECRET_KEY=sk_test_boot \
      -e API_INTERNAL_URL=http://127.0.0.1:9 "$image" >/dev/null
    deadline=$(($(date +%s) + BOOT_TIMEOUT_SECONDS))
    until [ "$(docker inspect -f '{{.State.Health.Status}}' "$name")" = healthy ]; do
      if [ "$(docker inspect -f '{{.State.Running}}' "$name")" != true ]; then
        docker logs "$name" 2>&1 | tail -50
        fail "the server exited"
      fi
      if [ "$(date +%s)" -ge "$deadline" ]; then
        docker logs "$name" 2>&1 | tail -50
        fail "not healthy within ${BOOT_TIMEOUT_SECONDS}s"
      fi
      sleep 2
    done
    reported="$(docker exec "$name" node -e \
      "fetch('http://127.0.0.1:'+process.env.PORT+'/api/health').then(r=>r.json()).then(j=>console.log(j.release))")"
    [ "$reported" = "$expected" ] || fail "/api/health reports '$reported'"
    log "healthy, /api/health reports ${expected:0:12}"
    ;;
  api | worker)
    # In main.ts's order: Nest's core is evaluated before nestjs-pino require()s it, which
    # would otherwise be a require cycle. process.exit: a module may open a handle on import.
    timeout "$BOOT_TIMEOUT_SECONDS" docker run --rm --entrypoint node "$image" --input-type=module \
      -e "await import('reflect-metadata'); await import('@nestjs/core');
          await import('./dist/app.module.js'); process.exit(0)" \
      || fail "the module graph did not load"
    log "module graph loaded, release ${expected:0:12}"
    ;;
  *) fail "unknown app" ;;
esac
