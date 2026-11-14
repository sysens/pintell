# syntax=docker/dockerfile:1
#
# @pintell/worker: NestJS 12 application context + BullMQ. Bun installs and builds; Node
# runs it (R3). One image serves every queue group; WORKER_QUEUES picks the queues.
# Build from the repository root:
#   docker build -f apps/worker/Dockerfile --build-arg GIT_SHA="$(git rev-parse HEAD)" .
#
# Every stage keeps WORKDIR /app: Bun's isolated linker may write absolute symlinks into
# node_modules, and they only resolve if the tree lives at the same path in every stage.

ARG NODE_VERSION=22.23
ARG BUN_VERSION=1.4.2
ARG TURBO_VERSION=2.11.3

FROM oven/bun:${BUN_VERSION}-slim AS bun

FROM node:${NODE_VERSION}-bookworm-slim AS base
COPY --from=bun /usr/local/bin/bun /usr/local/bin/bun
RUN ln -s bun /usr/local/bin/bunx
ENV TURBO_TELEMETRY_DISABLED=1 DO_NOT_TRACK=1
WORKDIR /app

FROM base AS pruner
ARG TURBO_VERSION
COPY . .
RUN --mount=type=cache,id=bun-install,target=/root/.bun/install/cache \
    bunx turbo@${TURBO_VERSION} prune @pintell/worker --docker

# Manifests only, so a source edit never re-runs the install.
FROM base AS deps
COPY --from=pruner /app/out/json/ ./
# The vendored @ifi tarballs (vendor/ifi, pinned by the root overrides): turbo prune
# copies only the ones a workspace names directly, and the install needs all of them.
COPY vendor/ ./vendor/
RUN --mount=type=cache,id=bun-install,target=/root/.bun/install/cache \
    bun install --frozen-lockfile

FROM deps AS builder
COPY --from=pruner /app/out/full/ ./
ARG TURBO_TEAM
ENV TURBO_TEAM=${TURBO_TEAM}
# The entrypoint and the parser threads it starts by file path must exist: a build that
# leaves one out fails here, not on the first document the worker opens.
RUN --mount=type=secret,id=turbo_token,env=TURBO_TOKEN \
    bunx turbo run build --filter=@pintell/worker \
 && test -f apps/worker/dist/main.js \
 && test -f packages/documents/dist/archive/archive-thread.js \
 && test -f packages/documents/dist/extract/pdf/pdf-thread.js \
 && test -f packages/documents/dist/extract/legacy/office-thread.js
# Compiled output, manifests and non-TypeScript assets only (see apps/api/Dockerfile).
RUN mkdir /release \
 && tar -C /app -cf - \
      --exclude=node_modules --exclude=.turbo --exclude=__fixtures__ --exclude=coverage \
      --exclude='*.ts' --exclude='*.tsx' --exclude='*.tsbuildinfo' --exclude='*.test.js' \
      --exclude='tsconfig*.json' --exclude='eslint.config.*' --exclude='vitest.config.*' \
      apps packages \
  | tar -C /release -xf -

FROM base AS prod-deps
COPY --from=pruner /app/out/json/ ./
COPY vendor/ ./vendor/
RUN --mount=type=cache,id=bun-install,target=/root/.bun/install/cache \
    bun install --frozen-lockfile --production

FROM node:${NODE_VERSION}-bookworm-slim AS runtime
# tini is PID 1: SIGTERM reaches Node so BullMQ workers stop taking jobs and finish the
# active ones inside the stop grace period; parser child processes are reaped.
RUN apt-get update \
 && apt-get install -y --no-install-recommends tini python3 python3-venv chromium fonts-liberation \
 && rm -rf /var/lib/apt/lists/*
RUN python3 -m venv /opt/adb-browser \
 && /opt/adb-browser/bin/pip install --no-cache-dir nodriver==0.48.1
# Health contract: the worker serves GET /health/live on WORKER_HEALTH_PORT, 200 while its
# BullMQ workers are running and connected to Redis, 503 otherwise. The port is internal
# only; the release a worker runs is verified through the API (see docs/DEPLOYMENT.md).
ENV NODE_ENV=production WORKER_HEALTH_PORT=9464
ENV ADB_BROWSER_PYTHON=/opt/adb-browser/bin/python ADB_CHROME_PATH=/usr/bin/chromium
WORKDIR /app
COPY --from=prod-deps /app ./
COPY --from=builder /release ./
USER node
WORKDIR /app/apps/worker
EXPOSE 9464
STOPSIGNAL SIGTERM
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:'+process.env.WORKER_HEALTH_PORT+'/health/live',{signal:AbortSignal.timeout(4000)}).then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"]

# Stamped last so every layer above stays cached. A worker on a stale image was the legacy
# incident this stamp exists for; the deploy reads it back and fails on a mismatch.
ARG GIT_SHA=unknown
ENV RELEASE=${GIT_SHA}
LABEL org.opencontainers.image.title="pintell-worker" \
      org.opencontainers.image.description="Pintell background worker (NestJS + BullMQ)" \
      org.opencontainers.image.revision="${GIT_SHA}"

ENTRYPOINT ["/usr/bin/tini", "--"]
CMD ["node", "--enable-source-maps", "dist/main.js"]
