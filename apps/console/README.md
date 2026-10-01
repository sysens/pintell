# @pintell/console

The operator console: Next.js 16 App Router, never indexed, every screen gated by the
Permify console modules the API reports in `GET /v1/me`. Runs on port 3001.

```
bun run dev        # next dev --port 3001 (needs .env.local, see .env.example)
bun run typecheck  # next typegen && tsc
bun run lint
bun run test       # vitest; jsdom is created by src/testing/setup.ts
bun run build      # standalone output, traced from the repository root
```

## Routes

| Path                          | Module          | Screen                                                                                                                                |
| ----------------------------- | --------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `/`                           | `dashboard`     | Totals, freshness, per-year histogram, top facets, sync health, archive progress, organization summary, manual runs; polls every 30 s |
| `/organizations`              | `organizations` | List with status/plan/text filters in the URL                                                                                         |
| `/organizations/[id]`         | `organizations` | Decision (confirm, reject with note), plan, token-limit override, monthly usage, members, question history                            |
| `/organizations/quota-policy` | `organizations` | Default monthly tokens per plan                                                                                                       |
| `/ingestion`                  | `ingestion`     | Sync runs (error detail per row) and manual runs                                                                                      |
| `/ingestion/backfill`         | `ingestion`     | Archive partitions: status/kind/text filters, progress, rescan / reset / run                                                          |
| `/queues`                     | `queues`        | Job counts per queue and recent failures; polls every 10 s                                                                            |
| `/system`                     | `system`        | Dependency health, workers, configuration; polls every 30 s                                                                           |
| `/experts`                    | `experts`       | Directory: every product filter in the URL, facet counts under the other filters, delete                                              |
| `/experts/new`                | `experts`       | Category first (active categories only), then the CV form; duplicate check by name / LinkedIn; photo via presigned PUT                |
| `/experts/[id]`               | `experts`       | Profile (roles derived from jobs, experience rich text through SafeHtml), edit, delete                                                |
| `/experts/[id]/edit`          | `experts`       | The same form, full replace                                                                                                           |
| `/experts/categories`         | `experts`       | Ordering, create / edit, activate / deactivate; delete reports `deleted` or `deactivated`                                             |
| `/experts/terms`              | `experts`       | The six vocabularies: search, usage, get-or-create, links into the directory                                                          |
| `/compliance`                 | `compliance`    | Open notices read / pending / stalled, layers, runs; polls every 3 s while a run is active, else 15 s; extraction triggers            |
| `/search-index`               | `index`         | Chunks (embedded, stale), sources by status, archive coverage, failures, embed model; polls every 30 s                                |
| `/documents`                  | `documents`     | Status / kind / stage / origin filters, retry bookkeeping, notice links, presigned open                                               |
| `/notices`, `/notices/[id]`   | `notices`       | List; detail with raw / sanitised / rendered body (`?view=`) and re-sanitise                                                          |
| `/explorer/…`                 | `explorer`      | Project → notice → document → requirement, breadcrumbs from `?project=` / `?notice=`                                                  |
| `/review`                     | `review`        | Requirements audit: grounding / layer / key / importance / review-status filters, evidence quote column, source links                 |
| `/review/queue`               | `review`        | Pending rows: `j`/`k` move, `a` approve, `r` reject (optional note), optimistic removal                                               |
| `/review/keys`                | `review`        | Requirement-key vocabulary: create, edit (canonical keys: active only), delete, merge into                                            |
| `/review/categories`          | `review`        | Category review CSV export and all-or-nothing import with a validated preview                                                         |
| `/audit`                      | `audit`         | Cursor-paginated audit log, filters in the URL, before/after viewer for `changes`                                                     |
| `/access/roles[/id]`          | super-admin     | Console roles (modules), members; self-lockout warnings                                                                               |
| `/access/users`               | super-admin     | Console users, their roles and effective modules; role membership per user                                                            |
| `/no-access`                  | signed in       | No module granted, or `?module=` refused; lists the screens that are open                                                             |
| `/sign-in/[[...sign-in]]`     | public          | Clerk sign-in                                                                                                                         |
| `/api/health`                 | public          | `{ status: 'ok', release }`, outside the proxy, never cached                                                                          |

Manual runs (sync per source, backfill, enrichment steps) show with the `ingestion` module and
extraction with `compliance`; the API decides in every case.

## Structure

```
src/
  proxy.ts               clerkMiddleware + per-request nonce CSP (health check excluded)
  env.ts, server-env.ts  typed public env (build time) and server env (runtime, lazy)
  instrumentation*.ts    Sentry, a no-op without a DSN
  i18n/                  next-intl without routing: locale cookie NEXT_LOCALE (uz default), setLocale action
  app/                   routes; (console)/ holds every screen behind the shell
  components/            shell (sidebar, top bar), feedback (confirm, toasts, errors, auto-refresh),
                         data (filters, pagination, badges, section cards), charts (year histogram)
  features/<screen>/     one folder per screen: view, columns, mutations
  lib/access             ConsoleAccess, pure decisions, requireModule / requireSuperAdmin, client context
  lib/nav                typed nav registry keyed by ConsoleModule, menu filtering
  lib/api                server client (Clerk token, API_INTERNAL_URL), useApi(), query keys, no-store fetch
  lib/url-state          typed URL params for list filters and pages
  lib/format, lib/polling
```

## Access

1. `src/proxy.ts` runs `clerkMiddleware` on every request except static files and
   `/api/health`, and sets the CSP. It does no path-based auth (Clerk deprecated
   `createRouteMatcher`): access is enforced where data is read.
2. `loadConsoleAccess()` (server, cached per request) calls `auth.protect()` and then
   `api.organization.me()`; the `(console)` layout renders the shell only for an operator
   with at least one module, and explains an API failure in place.
3. Each page calls `requireModule('<module>')` first. A missing module redirects to
   `/no-access?module=…`; a missing dashboard to the operator's first screen.
4. Client components read the same access with `useConsoleAccess()` / `useHasModule()` to
   hide controls. Hiding is ergonomics; the API checks every `/v1/console/*` call.

## Extension points (next screens)

1. **Menu entry**: add it to `MODULE_NAV[<module>].entries` in `src/lib/nav/registry.ts`
   (the record is typed over `ConsoleModule`, so a new contracts module cannot be forgotten)
   and a label under `nav` in `packages/i18n/src/messages/console-layout/{en,uz,ru}.ts`.
2. **Page**: `src/app/(console)/<path>/page.tsx`, server component, `await requireModule(...)`
   first, `generateMetadata` with the screen title, then render a client view from
   `src/features/<screen>/`.
3. **Super-admin screens** (roles, members, users): list them in `SUPER_ADMIN_NAV` and gate
   the page with `requireSuperAdmin()`.
4. **Data**: `useApi()` + TanStack Query with a key from `src/lib/api/query-keys.ts`; lists use
   `useUrlParams(SPEC)` with `enumParam` / `textParam` / `pageParam`, and for multi-value or
   schema-checked filters `enumListParam` / `schemaListParam` / `schemaParam` from
   `src/lib/url-state/list-params.ts` (one comma-separated parameter; `split()` hands out the
   typed values, `joinList()` writes them), `useListPagination` and the ui `DataTable`; polling
   with `polling()` / `pollWhile()` from `src/lib/polling.ts`.
5. **Mutations**: `useMutation` with `useFeedback()` toasts (`failed`, `jobQueued`, `succeeded`),
   wired to `ConfirmActionButton` (or `ConfirmDialog` when the dialog holds inputs, as the
   rejection note does). Not optimistic when the change grants or withdraws access.
6. **Copy**: a new `console*` namespace in `packages/i18n` (en canonical, uz/ru checked),
   registered in `canonical.ts`, `catalogues.ts` and `CLIENT_NAMESPACES` in `src/app/layout.tsx`.
   Screen namespaces: `consoleExperts`, `consoleExpertForm`, `consolePipeline` (compliance,
   index, notices, documents, explorer), `consoleReview`, `consoleAccess`, `consoleAudit`.
7. The expert experience editor (`features/expert-form/rich-text-*`) produces only
   paragraphs, bold, italic, lists and http/https/mailto links; stored HTML is rendered through
   `SafeHtml`. Cross-screen links follow the operator's modules (`features/content-shared/links.ts`).

## Environment

See `.env.example`. Public (build time): `NEXT_PUBLIC_APP_ENV`, `NEXT_PUBLIC_API_URL`,
`NEXT_PUBLIC_WEB_URL`, `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `NEXT_PUBLIC_SENTRY_DSN`,
`NEXT_PUBLIC_STORAGE_ORIGINS` (object-storage origins for presigned photo uploads and photos;
added to `connect-src` and `img-src`).
Server (runtime): `CLERK_SECRET_KEY`, `API_INTERNAL_URL`, `RELEASE`, `SENTRY_DSN`,
`SENTRY_TRACES_SAMPLE_RATE`, `APP_ENV`. Build: `SENTRY_ORG`, `SENTRY_PROJECT`, `SENTRY_AUTH_TOKEN`.

## Security

Nonce-based CSP per request (`script-src 'self' 'nonce-…' 'strict-dynamic'`, connections to
this origin, the API, Clerk, Sentry and the configured storage only, `frame-ancestors 'none'`); static headers in
`next.config.ts` (`X-Robots-Tag: noindex, nofollow`, HSTS, `nosniff`, `X-Frame-Options: DENY`,
Permissions-Policy). Every API call is `cache: 'no-store'`. Destructive actions ask first.
