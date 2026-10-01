/**
 * How the server-side API client caches, decided per request.
 *
 * - `public`: anonymous reads (lists, facets, stats, previews). Shared by every
 *   visitor, kept in the Next.js data cache for a minute and tagged so a sync
 *   can purge them early with `revalidateTag`.
 * - `member`: reads carrying a session token. Never cached: the answer depends
 *   on who asks, and the token itself is part of the request.
 */
export type ApiAccess = 'public' | 'member';

export const PUBLIC_REVALIDATE_SECONDS = 60;

/** Next.js limits: 256 characters per tag, 128 tags per request. */
const MAX_TAG_LENGTH = 256;

export type CachePolicy = { next: { revalidate: number; tags: string[] } } | { cache: 'no-store' };

/**
 * Tags for an API URL: `api` (everything), `api:<resource>` and `api:<path>`,
 * e.g. `/v1/tenders/OP1` → `api`, `api:tenders`, `api:/v1/tenders/OP1`.
 */
export function cacheTagsFor(url: string, extra: readonly string[] = []): string[] {
  let pathname: string;
  try {
    pathname = new URL(url).pathname;
  } catch {
    pathname = url.split('?')[0] ?? url;
  }
  const resource = pathname.replace(/^\/v\d+\//, '').split('/')[0] ?? '';
  const tags = ['api', resource === '' ? null : `api:${resource}`, `api:${pathname}`, ...extra];
  return [...new Set(tags.filter((tag): tag is string => tag !== null))].map((tag) =>
    tag.slice(0, MAX_TAG_LENGTH),
  );
}

export function cachePolicyFor(
  access: ApiAccess,
  url: string,
  tags: readonly string[] = [],
): CachePolicy {
  if (access === 'member') {
    return { cache: 'no-store' };
  }
  return { next: { revalidate: PUBLIC_REVALIDATE_SECONDS, tags: cacheTagsFor(url, tags) } };
}

export function requestUrl(input: RequestInfo | URL): string {
  if (typeof input === 'string') {
    return input;
  }
  return input instanceof URL ? input.href : input.url;
}
