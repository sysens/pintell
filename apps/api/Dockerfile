# syntax=docker/dockerfile:1
#
# @pintell/api: NestJS 12 on Fastify. Bun installs and builds; Node runs it (R3).
# Build from the repository root:
#   docker build -f apps/api/Dockerfile --build-arg GIT_SHA="$(git rev-parse HEAD)" .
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

# out/json holds only manifests + a pruned bun.lock; out/full holds the sources of
# @pintell/api and the workspaces it depends on. Nothing from the web apps gets in.
FROM base AS pruner
ARG TURBO_VERSION
COPY . .
RUN --mount=type=cache,id=bun-install,target=/root/.bun/install/cache \
    bunx turbo@${TURBO_VERSION} prune @pintell/api --docker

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
# The remote-cache token is a BuildKit secret: present for this RUN only, never in a layer.
# A build that leaves out the entrypoint, or the migrator the `migrate` service runs from
# this image, fails here rather than on deploy.
RUN --mount=type=secret,id=turbo_token,env=TURBO_TOKEN \
    bunx turbo run build --filter=@pintell/api \
 && test -f apps/api/dist/main.js \
 && test -f packages/db/dist/scripts/migrate.js \
 && test -f packages/authz/dist/scripts/push-schema.js
# The runtime gets compiled output, manifests and non-TypeScript assets (SQL migrations and
# their journal, schema.perm, prompt files). Sources, tests, fixtures and tool configs stay.
RUN mkdir /release \
 && tar -C /app -cf - \
      --exclude=node_modules --exclude=.turbo --exclude=__fixtures__ --exclude=coverage \
      --exclude='*.ts' --exclude='*.tsx' --exclude='*.tsbuildinfo' --exclude='*.test.js' \
      --exclude='tsconfig*.json' --exclude='eslint.config.*' --exclude='vitest.config.*' \
      apps packages \
  | tar -C /release -xf -

# A clean production-only install. Pruning dev dependencies out of the builder tree would
# leave the isolated store half-populated; a second frozen install cannot.
FROM base AS prod-deps
COPY --from=pruner /app/out/json/ ./
COPY vendor/ ./vendor/
RUN --mount=type=cache,id=bun-install,target=/root/.bun/install/cache \
    bun install --frozen-lockfile --production

FROM node:${NODE_VERSION}-bookworm-slim AS runtime
# tini is PID 1: it forwards SIGTERM to Node (so Nest's shutdown hooks drain requests and
# SSE streams) and reaps any child process a library spawns.
RUN apt-get update \
 && apt-get install -y --no-install-recommends tini \
 && rm -rf /var/lib/apt/lists/*
ENV NODE_ENV=production PORT=4000
WORKDIR /app
# Dependencies and code are separate layers: a deploy that changes only code pulls only the
# small second one. Both stay root-owned, so the app cannot rewrite itself.
COPY --from=prod-deps /app ./
COPY --from=builder /release ./
USER node
WORKDIR /app/apps/api
EXPOSE 4000
STOPSIGNAL SIGTERM
HEALTHCHECK --interval=15s --timeout=5s --start-period=30s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:'+(process.env.PORT||4000)+'/v1/health/live',{signal:AbortSignal.timeout(4000)}).then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"]

# The commit this image was built from, readable from the running process (RELEASE, which
# /v1/health/live reports and Sentry tags) and from the registry (OCI label). Deploys fail
# unless the live API reports the SHA they shipped: the legacy worker once ran a stale
# image for weeks with nothing saying so. Last, so every layer above stays cached.
ARG GIT_SHA=unknown
ENV RELEASE=${GIT_SHA}
LABEL org.opencontainers.image.title="pintell-api" \
      org.opencontainers.image.description="Pintell HTTP API (NestJS on Fastify)" \
      org.opencontainers.image.revision="${GIT_SHA}"

ENTRYPOINT ["/usr/bin/tini", "--"]
CMD ["node", "--enable-source-maps", "dist/main.js"]
