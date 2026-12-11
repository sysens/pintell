# @pintell/web

The public site and the vendor product: Next.js 16 App Router, every page under
`/[locale]` (`uz` default, `en`, `ru`), Clerk for sign-in, the Pintell API for data.
Design follows docs/DECISIONS.md R12 (a classic, dense tender-portal style).

```sh
cp .env.example .env.local   # fill in the Clerk keys
bun run dev                  # http://localhost:3000 → redirects to /uz
bun run typecheck && bun run lint && bun run test && bun run build
```

## Layout

| Path                | What lives there                                                                                                                     |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `src/proxy.ts`      | Clerk + next-intl + CSP. Anonymous visitors of member pages go to sign-in.                                                           |
| `src/env/`          | Typed env: `client.ts` (public, build time), `server.ts` (server only), `release.ts`.                                                |
| `src/config/csp.ts` | The Content-Security-Policy, one documented reason per origin.                                                                       |
| `src/i18n/`         | Routing, `Link`/`redirect` wrappers, request config, locale path helpers.                                                            |
| `src/lib/api/`      | `server.ts` (RSC/actions client + cache policy), `browser.ts` (`useApiClient`), `errors.ts`, `gated.ts`.                             |
| `src/lib/auth/`     | `requireMember()`, `requireSignedIn()`, the proxy's member-route matcher.                                                            |
| `src/lib/routes.ts` | Every internal address, including the member pages still to be built.                                                                |
| `src/lib/tenders/`  | Filter URL state, facets, chips, the tender slug.                                                                                    |
| `src/components/`   | `layout/`, `providers/`, `tenders/`, `tender-detail/`, `awards/`, `market/`, `auth/`, `legal/`, `common/`.                           |
| `messages`          | In `packages/i18n`: namespaces `webLayout`, `webHome`, `webTenders`, `webAwards`, `webCompanies`, `webAuth`, `webPages`, `webLegal`. |

## Building a member page

1. Put it under `src/app/[locale]/…` at the address already reserved in `src/lib/routes.ts`
   (`search`, `chat`, `experts`, `profile`, `savedSearches`, `notifications`,
   `organization`, `recommendations`, and per tender `routes.tenderTool(id, tool)` for
   `compliance`, `similar-awards`, `experts`, `tor-letter`, `partners`). The tender page
   already links to the tender tools (`components/tender-detail/member-tools.tsx`) and the
   header links to `/experts` and `/search`.
2. First line of the page: `const { me, api, locale } = await requireMember(routes.chat);`.
   It redirects anonymous → sign-in (and back), no organization → `/onboarding`,
   pending/rejected → `/access-check` (which signs the member out and the sign-in page says
   the organization is not confirmed yet), and throws on any other API failure. In a Server Action
   pass the locale: `requireMember(path, locale)`. `api` is member-scoped and never cached.
3. A new top-level member prefix goes into `MEMBER_PREFIXES` in `lib/auth/member-routes.ts`
   (a new tender tool into `TENDER_TOOL_SEGMENTS` in `lib/tenders/tender-slug.ts`), so the
   proxy redirects anonymous visitors in one hop. The page check stays authoritative.
4. Client components fetch with `useApiClient()` inside TanStack Query (provider, retry
   policy and 60 s `staleTime` are set up); show errors with `useApiErrorMessage()`.
5. Messages: add a namespace (`webCompliance`, …) to `packages/i18n` (README there), then
   add it to `CLIENT_NAMESPACES` in `app/[locale]/layout.tsx` only if client components use it.
6. `@pintell/ui` has the PDF-free building blocks; `pdfjs-dist` is installed for the source
   viewer. The CSP already allows `blob:` workers.

## Data and caching

- `createServerApi()` — anonymous, `next: { revalidate: 60, tags }` (tags `api`,
  `api:<resource>`, `api:<path>` plus extras); purge with `revalidateTag` after a sync.
- `createServerApi({ access: 'member' })` — the viewer's Clerk token, `cache: 'no-store'`.
- `createViewerApi()` — member client for signed-in visitors, public one otherwise (tender
  detail answers `preview` or `full` by viewer).
- `gated(read)` turns "members only" API answers into a value rendered by `MembersOnly`;
  `settle(area, read)` degrades optional reads (stats, facets) and reports them to Sentry.

## Security, privacy, observability

- CSP with a per-request nonce (`'strict-dynamic'`), set in `proxy.ts`; static headers
  (HSTS, frame denial, referrer, permissions) in `next.config.ts`.
- PostHog loads only with a key, the visitor's consent (cookie `pintell_consent`) and no
  DNT/GPC signal; page views are sent on route change. Consent can be changed on the
  privacy page.
- Sentry in all runtimes, off without a DSN. `GET /api/health` → `{ status, release }`.
- Onboarding stores type/country on the Clerk organization's public metadata and the
  consent (version + time) on the user's private metadata, then updates the API vendor
  profile when the API accepts it (it may refuse until the organization is confirmed).
