# Pintell

Procurement intelligence for vendors bidding on multilateral development bank tenders
(World Bank, ADB, EBRD). Pintell mirrors procurement notices, reads their qualification
requirements with a grounded extraction pipeline, and tells a vendor organization whether
it qualifies, why, and what it still has to supply — with every claim tied to a verbatim
quote in the source document.

## Repository

| Path           | What it is                                                          |
| -------------- | ------------------------------------------------------------------- |
| `apps/web`     | Public site and vendor product (Next.js 16, App Router)             |
| `apps/console` | Operator console (Next.js 16)                                       |
| `apps/api`     | HTTP API `/v1` (NestJS 12 on Fastify)                               |
| `apps/worker`  | Background processors (NestJS 12 + BullMQ)                          |
| `packages/*`   | Shared libraries — see [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) |
| `infra/`       | Local and production infrastructure configuration                   |
| `evaluation/`  | Gold set for measuring extraction quality                           |

Start with [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md), then
[docs/CONVENTIONS.md](docs/CONVENTIONS.md). Why things are the way they are:
[docs/DECISIONS.md](docs/DECISIONS.md). Feature coverage against the previous system:
[docs/LEGACY-PARITY.md](docs/LEGACY-PARITY.md). Operations:
[docs/DEPLOYMENT.md](docs/DEPLOYMENT.md), [docs/RUNBOOK.md](docs/RUNBOOK.md).

## Requirements

- Bun 1.4+ (package manager, script runner)
- Node.js 26.13+ (runtime for the apps)
- Docker (local PostgreSQL + pgvector, Redis, MinIO, Permify)
- A Clerk development instance (publishable + secret key)

## Local development

```bash
bun install
bunx turbo run build --filter='./packages/*'   # workspaces are consumed from their dist/
cp .env.example .env            # fill in Clerk keys; model keys are optional locally
bun run infra:up                # PostgreSQL, Redis, MinIO, Permify
bun run db:migrate
bun run db:seed
bun run authz:schema            # push the Permify schema
bun run dev                     # api :4000, web :3000, console :3001, worker
```

The build step comes first because every workspace package exports only `dist/`: without
it the scripts fail with "Cannot find module '@pintell/contracts'". `bun run dev` rebuilds
packages itself; run the build again after pulling changes to a package before a script.

Local MinIO stands in for Cloudflare R2. MinIO stopped publishing images to Docker Hub and
quay.io in 2026, so the dev compose runs Bitnami's frozen `bitnamilegacy/minio:2025.4.22`
(which also carries `mc` for `minio-init`). It receives no updates: fine on a developer's
loopback interface, never for anything reachable. Production uses R2.

Clerk: enable Organizations on the development instance (leave forced organization
selection off). Webhooks are optional locally — the first `/v1/me` after sign-up syncs
the account — but the API still refuses to boot without a `CLERK_WEBHOOK_SIGNING_SECRET`
shaped like a Svix secret: keep the placeholder from `.env.example`
(`whsec_ZGV2LXBsYWNlaG9sZGVy`; the part after `whsec_` must be base64, so `whsec_dev` is
rejected). To receive webhooks, relay them to the API:

```bash
clerk webhooks listen --token "$(clerk webhooks token)" --forward-to http://localhost:4000/v1/webhooks/clerk
```

Add the printed relay URL as a webhook endpoint in the Clerk Dashboard (`user.*`,
`organization.*`, `organizationMembership.*`) and put that endpoint's signing secret in
`CLERK_WEBHOOK_SIGNING_SECRET`.

## Quality gates

```bash
bun run check        # typecheck + lint + test for every workspace, then the 300-line rule
bun run build
```

The same gates run in CI on every pull request.
