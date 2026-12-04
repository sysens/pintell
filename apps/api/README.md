# @pintell/api

HTTP API `/v1/*` — NestJS 12 on Fastify 5, ESM. Stateless: anything slow, paid or
retryable is a BullMQ job for `apps/worker`.

```
bun run dev        # nest start --watch, loads ../../.env if present (Node ≥ 26.13, see .node-version)
bun run build      # tsc → dist/
bun run start      # node dist/main.js with source maps, loads ../../.env if present
bun run test       # vitest (no network; see src/testing/)
```

## Request pipeline

Every route passes, in order (wired in `src/common/http-pipeline.module.ts`):

1. **ClerkAuthGuard** — `Authorization: Bearer <Clerk session JWT>`; closed by default.
   `@Public()` skips it, `@OptionalAuth()` admits anonymous callers (principal `null`).
2. **RateLimitGuard** — one named budget per request (see _Rate limits_).
3. **AuthorizationGuard** — `@Require…()` decorators, answered by Permify.
4. **Validation** — `@Body({ schema })`, `@Query({ schema })`, `@Param('id', { schema })`
   with the Zod schemas from `@pintell/contracts`; failures are 400 `invalid` + `fields`.
5. Handler → **response schema** (`@SerializeOptions({ schema })`: validates and strips the
   output) → **Cache-Control** (`private, no-store` unless `@PublicCache()`).

Anything thrown ends in `ApiExceptionFilter`: the contracts envelope
`{ error: { code, message, status, requestId, retryAfterSeconds?, fields? } }`, `no-store`,
`Retry-After` when relevant. Throw `new AppError(code, status, message?, extras)` for
expected outcomes; unknown errors become 500 `internal_error` (logged + Sentry).

## Adding a feature module

1. Create `src/modules/<feature>/` with `<feature>.module.ts`, controllers, services.
2. Append the module to `FEATURE_MODULES` in `src/modules/feature-modules.ts`. Nothing else.
3. Controllers use the contracts paths (`@Controller('tenders')` → `/v1/tenders`).

```ts
@Controller('tenders')
export class TendersController {
  @Get()
  @OptionalAuth()
  @PublicCache({ sMaxAge: 60, staleWhileRevalidate: 300 })
  @SerializeOptions({ schema: tenderListResponseSchema })
  list(@Query({ schema: tenderListQuerySchema }) query: TenderListQuery, @OptionalPrincipal() principal: Principal | null) { … }

  @Get(':id/requirements')
  @RequireOrganization()
  @SerializeOptions({ schema: tenderRequirementsSchema })
  requirements(@Param('id', { schema: noticeIdSchema }) id: string, @CurrentPrincipal() principal: Principal) { … }
}
```

Global services (inject anywhere, no module import needed):

| Need               | Inject                                                                         | Notes                                                    |
| ------------------ | ------------------------------------------------------------------------------ | -------------------------------------------------------- |
| SQL                | `@InjectDatabase() db: DatabaseHandle` → `db.db`                               | Drizzle; pass `tx` to helpers in transactions            |
| Enqueue work       | `JobsService.enqueue('extract', 'extract-notice', input, { requestId })`       | typed per queue; Redis down → 503 `task_dispatch_failed` |
| Read-through cache | `CacheService.getOrLoad({ namespace, key, ttlSeconds, tags, schema }, load)`   | Redis trouble degrades to `load()`                       |
| Permissions        | `PermissionsService.check(...)`, `AccessPolicy.assert(principal, requirement)` | outages → 503, never "allowed"                           |
| Token budget       | `TokenQuotaService.reserve / settle / release / withReservation`               | 429 `quota_exhausted`                                    |
| Audit              | `AuditService.record(entry, tx)` + `clientInfo(request)`                       | pass the transaction making the change                   |
| Files              | `@InjectObjectStore() store: ObjectStore`                                      | presigned R2 URLs only; bodies never pass through        |
| Clerk              | `ClerkDirectory` (reads), `@Inject(CLERK_CLIENT)` (anything else)              | 404 → `null`, failures → 503                             |
| Locks              | `RedisLockService.runExclusive(name, ttlMs, work)`                             | advisory; `busy` when held elsewhere                     |
| Analytics          | `@InjectAnalytics() analytics: Analytics`                                      | no-op without `POSTHOG_KEY`                              |
| Logging            | `@InjectPinoLogger(Name.name) logger: PinoLogger`                              | request id bound; mask e-mails/phones                    |
| Shutdown           | `LifecycleService.shutdownSignal`                                              | abort long work (streams) on it                          |

HTTP helpers in `src/common/http/`: `toLimitOffset` / `buildPage` (numbered pages, depth-capped),
`PublicCache` / `cacheControlFor`, `streamSse(request, reply, { schema, shutdownSignal, logger,
onError }, produce)` (contracts-validated events, `: keep-alive` every 15 s, cleanup on
disconnect/shutdown; do quota/authorization checks _before_ calling it), `resolveLocale` /
`@RequestLocale()` (`?lang=` → `Accept-Language` → `uz`).

## Authorization decorators

| Decorator                                          | Permify check              | Refusal                                                                                              |
| -------------------------------------------------- | -------------------------- | ---------------------------------------------------------------------------------------------------- |
| `@RequireOrganization()`                           | `organization#use_product` | 403 `organization_required` / `organization_pending` / `organization_rejected` / `permission_denied` |
| `@RequireOrganization({ allowUnconfirmed: true })` | `organization#view`        | same                                                                                                 |
| `@RequireOrganizationAdmin()`                      | `organization#manage`      | 403                                                                                                  |
| `@RequireConsoleModule('organizations')`           | `console_module#open`      | 403 `module_required`                                                                                |
| `@RequirePlatformAdmin()`                          | `platform#administer`      | 403 `platform_admin_required`                                                                        |

Class- and method-level decorators combine. The organization is always the session's
active one; never take an organization id from the client. Confirming an organization
(console) must write the Permify attribute `organization:<id>$confirmed = true`.

## Rate limits

Redis-backed (`pintell:rl:{<policy>:<hash>}:hits|block`, one Lua round trip), shared by all
replicas, per user when signed in, per client IP otherwise. Budgets in
`src/common/rate-limit/rate-limit.policies.ts`: `default` 300/min (anonymous), `member`
600/min, `chat` 20/min, `uploads` 30/min, `console-actions` 60/min. Choose with
`@RateLimit('chat')`; opt out with `@SkipRateLimit()`. Redis down → requests pass (logged).

## Redis keys

| Key                                              | Owner                                                                                   |
| ------------------------------------------------ | --------------------------------------------------------------------------------------- |
| `pintell:cache:tag:<tag>`                        | integer version; `INCR` invalidates (`tenders` is bumped by the worker after each sync) |
| `pintell:cache:<namespace>:<tag>.<v>,…:<sha256>` | cached JSON with TTL                                                                    |
| `pintell:rl:{…}:hits` / `:block`                 | rate limits                                                                             |
| `pintell:webhook:clerk:<svix-id>`                | processed webhook ids (3 days)                                                          |
| `pintell:lock:<name>`                            | `RedisLockService`                                                                      |
| `pintell:worker:heartbeat:<id>`                  | written by workers, read by `/v1/health/ready`                                          |
| `pintell:*` (BullMQ)                             | queues, prefix `pintell`                                                                |

## Clerk mirror

`POST /v1/webhooks/clerk` verifies the Svix signature over the raw body, deduplicates by
`svix-id`, then _reconciles_: the event only names the entity, its current state is read
back from Clerk under a per-entity lock and written to PostgreSQL and Permify. Late,
duplicate and out-of-order deliveries converge; deletions are final. `GET /v1/me` runs the
same reconcile for rows whose webhook has not landed yet.

## Model configuration (chat, search, ToR letters)

Read once at boot by `src/modules/models` (invalid values stop the process). Without
`ANTHROPIC_API_KEY` ToR letters answer 503 `feature_disabled`, and chat still streams the
retrieved passages as an unwritten answer (`unanswered: model_unavailable`) without touching
the quota; without `GEMINI_API_KEY` search and chat run lexical-only and say so
(`degradedReason`), and Claude Sonnet 5.5 first turns each question into up to four English
keyword queries (`searchTerms`, logged as `search`), so a question in Uzbek or Russian still
finds the English passages.

| Variable                | Default             | Used for                                                          |
| ----------------------- | ------------------- | ----------------------------------------------------------------- |
| `ANTHROPIC_API_KEY`     | —                   | chat answers, ToR letters                                         |
| `GEMINI_API_KEY`        | —                   | query embeddings (search, chat, answer cache)                     |
| `CHAT_MODEL`            | `claude-sonnet-5-5` | the capable tier (every question the router does not call lookup) |
| `CHAT_EFFORT`           | `medium`            | effort of the capable tier (`low`…`max`)                          |
| `CHAT_FAST_MODEL`       | unset (off)         | lookup tier; unset keeps every question on `CHAT_MODEL`           |
| `CHAT_FAST_EFFORT`      | `low`               | effort of the lookup tier                                         |
| `CHAT_MAX_TOKENS`       | `8000`              | output cap per answer, also reserved from the quota               |
| `CHAT_COUNTRY_GROUP`    | `cis_plus`          | region of the "open tenders" record; `all` = every country        |
| `TOR_LETTER_MODEL`      | `claude-sonnet-5-5` | ToR request letters                                               |
| `TOR_LETTER_EFFORT`     | `low`               | letters are short prose; low keeps the first token quick          |
| `TOR_LETTER_MAX_TOKENS` | `4000`              | output cap per letter, also reserved                              |
| `AI_REFUSAL_FALLBACK`   | `true`              | server-side refusal fallback; off on Bedrock/Vertex/Foundry       |
| `ANTHROPIC_TIMEOUT_MS`  | `120000`            | per-call timeout of an interactive model call                     |
| `RERANK_BACKEND`        | `none`              | `cohere` reorders chat passages; a failure keeps retrieval order  |
| `COHERE_API_KEY`        | —                   | required when `RERANK_BACKEND=cohere` (boot fails without it)     |
| `RERANK_MODEL`          | `rerank-v3.5`       | Cohere rerank model                                               |
| `RERANK_TIMEOUT_MS`     | `5000`              | per-call timeout; the answer never waits longer for a reorder     |
| `RERANK_TOP_N`          | `5`                 | passages kept after reranking                                     |

Paid streams (`POST /v1/chat/stream`, `POST /v1/tenders/:id/tor-request-letter`) are
`@RateLimit('chat')`, reserve the worst case (estimated prompt + max output) before the stream
opens (429 `quota_exhausted` otherwise), settle the provider's reported usage, release on a
cache hit, an empty retrieval or a failure before the model, and on a client disconnect abort
the model call and settle the estimated prompt plus the text already streamed.

## Environment

Root `.env.example`, plus API-only variables: `PORT` (4000), `HOST`, `CORS_ALLOWED_ORIGINS`,
`CLERK_JWT_KEY` (PEM; networkless JWT verification), `TRUSTED_PROXY_HOPS` (1; 2 when Traefik
appends the Cloudflare edge address), `SHUTDOWN_DRAIN_MS` (5000),
`RATE_LIMIT_EXEMPT_PRIVATE_NETWORKS` (true). Invalid configuration stops the process at boot
with every problem listed.
