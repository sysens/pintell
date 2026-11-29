# Conventions

These rules are enforced by tooling where possible (ESLint, TypeScript, `check:lines`).
Where tooling cannot enforce them, reviewers do.

## Non-negotiables

1. **No `any`, no `unknown`.** Model the type. Data crossing a trust boundary (HTTP
   bodies, upstream JSON/HTML, env vars, JSONB columns, model output, `localStorage`)
   is parsed with a Zod schema at the boundary: `schema.parse(await response.json())`.
   The single sanctioned `unknown` is `ensureError` in `@pintell/contracts`, the adapter
   for `catch` bindings: `catch (error) { const failure = ensureError(error); … }`.
2. **No file over 300 lines** — including tests, CSS and config. Split by responsibility,
   not by cutting a function in half.
3. **Strict TypeScript 6** (`strict`, `noUncheckedIndexedAccess`, `noImplicitOverride`,
   `verbatimModuleSyntax`). No `@ts-ignore`; `@ts-expect-error` only in tests with a reason.
4. **No silent failure.** Never swallow an error. Degrade explicitly and record why
   (the legacy system's best trait: every fallback is visible to the caller).
5. **No invented facts.** Every requirement shown to a vendor carries a verbatim quote
   found in its source; highlights are located by exact match, never guessed.

## Code style

- ESM everywhere. In Node packages and Nest apps, relative imports end in `.js`
  (`./tender.service.js`). Next apps use bundler resolution (no extension).
- Import other workspaces by package name and declared subpath only
  (`@pintell/domain/compliance`), never by relative path or `dist/`.
- File names are `kebab-case`. React components are `PascalCase` exports.
  Nest: `*.module.ts`, `*.controller.ts`, `*.service.ts`, `*.repository.ts`, `*.guard.ts`.
- Prefer small pure functions and explicit return types on exported functions.
- Comments explain _why_, constraints and measured facts — not what the next line does.
  No commented-out code, no `console.log`, no placeholder text, no emoji in code or UI.
- User-facing text lives in `@pintell/i18n` (uz/en/ru). No hard-coded UI strings.

## Package boilerplate

Every compiled package copies `packages/contracts`:
`package.json` (scripts `build`, `dev`, `typecheck`, `lint`, `test`), `tsconfig.json`
(noEmit, includes `src` and `*.config.ts`), `tsconfig.build.json` (emits `src` → `dist`,
excludes tests and fixtures), `eslint.config.js` (one preset from `@pintell/config-eslint`),
`vitest.config.ts`. Public API is re-exported from `src/index.ts` (or the subpath
`index.ts` files declared in `exports`).

## Dependencies

Do not run `bun add` or `bun install` inside a package while others are working — the
lockfile is shared. Dependencies are declared up front; if something is missing, record
it and it is added in one install.

## Errors

- The API answers every failure with the envelope in `@pintell/contracts`
  (`{ error: { code, message, status, requestId, fields? } }`) and a code from
  `ERROR_CODES`. Clients translate the code.
- Domain functions return results (`{ ok: true, value } | { ok: false, reason }`) for
  expected outcomes and throw only for programmer errors.

## Data and time

- Timestamps are `timestamptz` in UTC. Format on the client with date-fns and the
  active locale; Uzbek month names come from the i18n package, not the browser.
- Money is `numeric(18,2)` + ISO currency code. Values in different currencies are never
  compared without an explicit FX conversion; without a rate the verdict is `unknown`
  with reason `currency_mismatch`.
- JSONB columns are typed with `.$type<T>()` **and** validated with the matching Zod
  schema on write.
- In a `sql` template bind a timestamp as `date.toISOString()`, never the `Date` itself:
  Drizzle encodes only a column's own values, and the driver refuses a `Date` it is
  handed raw. PostgreSQL decides every parameter's type, so a value in a place where the
  query does not (the select list, an argument of an overloaded function) needs a cast:
  `${flag}::boolean`.

## Security

- Validate every input (body, query, params, headers you rely on) with Zod.
- Authorize every resource access through Permify; never trust an id from the client.
- SQL only through Drizzle builders or the `sql` template (parameterised). No string
  concatenation into SQL.
- Outbound HTTP to user- or notice-supplied URLs goes through the SSRF-safe fetcher in
  `@pintell/documents` (scheme allow-list, DNS pinning, private-range block on every
  redirect hop, size cap, timeouts).
- HTML from upstream is sanitised with the allow-list in `@pintell/domain/tenders`
  before storage; the front end still renders it through the shared `SafeHtml` component.
- Secrets only in env; never logged. Logs mask e-mails and phone numbers.

## Testing

- Vitest, colocated `*.test.ts(x)`. Pure domain code is tested exhaustively (ported
  legacy tests are the floor, not the ceiling).
- No live network in tests. Scrapers are tested against saved pages in
  `src/**/__fixtures__/`; model calls against scripted clients.
- Front ends: component tests with Testing Library for non-trivial components;
  Playwright smoke tests for the critical journeys.

## Commits

Conventional Commits (`feat(api): …`, `fix(worker): …`). One logical change per commit.
