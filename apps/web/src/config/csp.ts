/**
 * Content-Security-Policy for every page, built per request in `proxy.ts`
 * with a fresh nonce. Scripts run only with the nonce ('strict-dynamic' lets a
 * trusted script load its own chunks), so an injected <script> never executes.
 * Each origin below is listed for one named reason; add a new one the same way.
 */
export interface CspSources {
  nonce: string;
  /** Development adds 'unsafe-eval' (React's error overlay) and websocket HMR. */
  development: boolean;
  /** Browser-side API calls (TanStack Query, streams, uploads). */
  apiOrigin: string;
  /** Clerk Frontend API host from the publishable key: clerk-js, the UI bundle and its API. */
  clerkFrontendApi: string | null;
  /** Sentry ingest origin from the DSN; absent when Sentry is off. */
  sentryOrigin: string | null;
  /** PostHog API host; absent when analytics is off. */
  posthogHost: string | null;
  /** Object storage: the browser PUTs uploads to and reads documents from presigned URLs there. */
  storageOrigin?: string | null;
}

/** Cloudflare Turnstile, which Clerk's bot protection renders on sign-up. */
const TURNSTILE = 'https://challenges.cloudflare.com';
/** Clerk-hosted avatars shown in the user and organization menus. */
const CLERK_IMAGES = 'https://img.clerk.com';
/** World Bank staff portraits, hotlinked from the Bank's own CDNs (never re-hosted). */
const WORLD_BANK_IMAGES = ['https://*.scene7.com', 'https://*.worldbank.org'];

/** PostHog's cloud serves its lazily loaded scripts from a sibling `-assets` host. */
export function posthogAssetsHost(host: string): string | null {
  const match = /^https:\/\/(us|eu)\.i\.posthog\.com$/.exec(host);
  return match ? `https://${match[1] ?? 'eu'}-assets.i.posthog.com` : null;
}

function compact(values: readonly (string | null | false)[]): string[] {
  return values.filter((value): value is string => typeof value === 'string' && value !== '');
}

export function buildContentSecurityPolicy(sources: CspSources): string {
  const clerk = sources.clerkFrontendApi === null ? null : `https://${sources.clerkFrontendApi}`;
  const posthogAssets =
    sources.posthogHost === null ? null : posthogAssetsHost(sources.posthogHost);
  const directives: Record<string, string[]> = {
    'default-src': ["'self'"],
    'script-src': compact([
      "'self'",
      `'nonce-${sources.nonce}'`,
      "'strict-dynamic'",
      // Host sources only matter to browsers without 'strict-dynamic' (CSP level 2).
      clerk,
      TURNSTILE,
      posthogAssets,
      sources.development && "'unsafe-eval'",
    ]),
    // Clerk's components inject <style> elements at runtime; a style nonce would
    // disable 'unsafe-inline' and break them. Styles cannot execute code.
    'style-src': ["'self'", "'unsafe-inline'"],
    'img-src': compact([
      "'self'",
      'data:',
      'blob:',
      // Bank logos, served by the API from our own storage.
      sources.apiOrigin,
      CLERK_IMAGES,
      ...WORLD_BANK_IMAGES,
      sources.storageOrigin ?? null,
    ]),
    'font-src': ["'self'", 'data:'],
    'connect-src': compact([
      "'self'",
      sources.apiOrigin,
      sources.storageOrigin ?? null,
      clerk,
      sources.sentryOrigin,
      sources.posthogHost,
      posthogAssets,
      sources.development && 'ws:',
    ]),
    'frame-src': ["'self'", TURNSTILE],
    // Clerk and the PDF viewer start workers from blob URLs.
    'worker-src': ["'self'", 'blob:'],
    'manifest-src': ["'self'"],
    'media-src': ["'self'"],
    'object-src': ["'none'"],
    'base-uri': ["'self'"],
    'form-action': ["'self'"],
    'frame-ancestors': ["'none'"],
  };
  const policy = Object.entries(directives).map(([name, values]) => `${name} ${values.join(' ')}`);
  if (!sources.development) {
    policy.push('upgrade-insecure-requests');
  }
  return policy.join('; ');
}

/** 128 random bits, base64: unguessable per response, and free of HTML-special characters. */
export function createNonce(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return btoa(String.fromCharCode(...bytes));
}
