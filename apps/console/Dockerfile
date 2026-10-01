# syntax=docker/dockerfile:1
#
# @pintell/console: operator console, Next.js 16 App Router, `output: 'standalone'`, run by
# Node (R3). NEXT_PUBLIC_* values are inlined at build time, so the image is built once per
# environment (tags <sha>-staging / <sha>-production). Build from the repository root:
#   docker build -f apps/console/Dockerfile --build-arg GIT_SHA="$(git rev-parse HEAD)" \
#     --build-arg NEXT_PUBLIC_APP_ENV=staging --build-arg NEXT_PUBLIC_API_URL=... .
#
# Every stage keeps WORKDIR /app: Bun's isolated linker may write absolute symlinks, and
# Next's standalone output copies them verbatim.

ARG NODE_VERSION=22.23
ARG BUN_VERSION=1.4.2
ARG TURBO_VERSION=2.11.3

FROM oven/bun:${BUN_VERSION}-slim AS bun

FROM node:${NODE_VERSION}-bookworm-slim AS base
COPY --from=bun /usr/local/bin/bun /usr/local/bin/bun
RUN ln -s bun /usr/local/bin/bunx
ENV TURBO_TELEMETRY_DISABLED=1 NEXT_TELEMETRY_DISABLED=1 DO_NOT_TRACK=1
WORKDIR /app

FROM base AS pruner
ARG TURBO_VERSION
COPY . .
RUN --mount=type=cache,id=bun-install,target=/root/.bun/install/cache \
    bunx turbo@${TURBO_VERSION} prune @pintell/console --docker

# Manifests only, so a source edit never re-runs the install.
FROM base AS deps
COPY --from=pruner /app/out/json/ ./
RUN --mount=type=cache,id=bun-install,target=/root/.bun/install/cache \
    bun install --frozen-lockfile

FROM deps AS builder
COPY --from=pruner /app/out/full/ ./
# Public, per-environment configuration inlined into the browser bundle. Never secrets.
ARG NEXT_PUBLIC_APP_ENV
ARG NEXT_PUBLIC_WEB_URL
ARG NEXT_PUBLIC_API_URL
ARG NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY
ARG NEXT_PUBLIC_SENTRY_DSN
ARG NEXT_PUBLIC_STORAGE_ORIGINS
ARG SENTRY_ORG
ARG SENTRY_PROJECT
ARG TURBO_TEAM
ARG GIT_SHA=unknown
ENV NEXT_PUBLIC_APP_ENV=${NEXT_PUBLIC_APP_ENV} \
    NEXT_PUBLIC_WEB_URL=${NEXT_PUBLIC_WEB_URL} \
    NEXT_PUBLIC_API_URL=${NEXT_PUBLIC_API_URL} \
    NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=${NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY} \
    NEXT_PUBLIC_SENTRY_DSN=${NEXT_PUBLIC_SENTRY_DSN} \
    NEXT_PUBLIC_STORAGE_ORIGINS=${NEXT_PUBLIC_STORAGE_ORIGINS} \
    SENTRY_ORG=${SENTRY_ORG} \
    SENTRY_PROJECT=${SENTRY_PROJECT} \
    SENTRY_RELEASE=${GIT_SHA} \
    TURBO_TEAM=${TURBO_TEAM}
# public/ is optional in a Next app but the runtime COPY below is not.
RUN mkdir -p apps/console/public
# Secrets (Sentry source-map upload, Turbo remote cache) exist for this RUN only.
RUN --mount=type=secret,id=sentry_auth_token,env=SENTRY_AUTH_TOKEN \
    --mount=type=secret,id=turbo_token,env=TURBO_TOKEN \
    --mount=type=cache,id=next-cache-console,target=/app/apps/console/.next/cache \
    bunx turbo run build --filter=@pintell/console \
 && test -f apps/console/.next/standalone/apps/console/server.js

FROM node:${NODE_VERSION}-bookworm-slim AS runtime
# tini is PID 1 so SIGTERM reaches the Next server and open responses can finish.
RUN apt-get update \
 && apt-get install -y --no-install-recommends tini \
 && rm -rf /var/lib/apt/lists/*
# HOSTNAME must be overridden: Docker sets it to the container id.
ENV NODE_ENV=production PORT=3001 HOSTNAME=0.0.0.0 NEXT_TELEMETRY_DISABLED=1
WORKDIR /app
COPY --from=builder /app/apps/console/.next/standalone ./
COPY --from=builder /app/apps/console/.next/static ./apps/console/.next/static
COPY --from=builder /app/apps/console/public ./apps/console/public
# The only writable path: Next's fetch/ISR/image cache. The code stays root-owned.
RUN mkdir -p apps/console/.next/cache && chown node:node apps/console/.next/cache
USER node
WORKDIR /app/apps/console
EXPOSE 3001
STOPSIGNAL SIGTERM
HEALTHCHECK --interval=15s --timeout=5s --start-period=20s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:'+process.env.PORT+'/api/health',{signal:AbortSignal.timeout(4000)}).then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"]

# Stamped last so the layers above stay cached; /api/health reports it for the readback.
ARG GIT_SHA=unknown
ENV RELEASE=${GIT_SHA}
LABEL org.opencontainers.image.title="pintell-console" \
      org.opencontainers.image.description="Pintell operator console (Next.js)" \
      org.opencontainers.image.revision="${GIT_SHA}"

ENTRYPOINT ["/usr/bin/tini", "--"]
CMD ["node", "server.js"]
