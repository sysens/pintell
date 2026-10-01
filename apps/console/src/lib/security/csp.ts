/**
 * The console's Content-Security-Policy, built per request by the proxy with a fresh
 * nonce. Scripts run only from this origin with the nonce ('strict-dynamic' lets those
 * scripts load their chunks and Clerk's bundle); connections go only to this origin, the
 * Pintell API, Clerk, Sentry and the configured object storage (presigned photo uploads).
 * Inline style attributes stay allowed: Radix positions popovers with them and Clerk
 * injects its component styles at runtime.
 */
export interface CspOptions {
  nonce: string;
  /** Origin of the public API (`NEXT_PUBLIC_API_URL`). */
  apiOrigin: string;
  /** Clerk Frontend API host from the publishable key, e.g. `clerk.example.com`. */
  clerkFrontendApi: string | null;
  /** Sentry ingest origin from the DSN, when error reporting is on. */
  sentryOrigin: string | null;
  /** Object storage origins: presigned uploads (`connect-src`) and the images they hold. */
  storageOrigins: readonly string[];
  /** `next dev` needs `eval` for React's debugging stack traces. */
  development: boolean;
}

const CLERK_IMAGES = 'https://img.clerk.com';
const CLERK_TELEMETRY = ['https://clerk-telemetry.com', 'https://*.clerk-telemetry.com'];
const CLERK_BOT_PROTECTION = 'https://challenges.cloudflare.com';

export function buildContentSecurityPolicy(options: CspOptions): string {
  const clerk = options.clerkFrontendApi === null ? [] : [`https://${options.clerkFrontendApi}`];
  const directives: [string, string[]][] = [
    ['default-src', ["'self'"]],
    [
      'script-src',
      [
        "'self'",
        `'nonce-${options.nonce}'`,
        "'strict-dynamic'",
        ...clerk,
        CLERK_BOT_PROTECTION,
        ...(options.development ? ["'unsafe-eval'"] : []),
      ],
    ],
    ['style-src', ["'self'", "'unsafe-inline'"]],
    ['img-src', ["'self'", 'data:', 'blob:', CLERK_IMAGES, ...options.storageOrigins]],
    ['font-src', ["'self'", 'data:']],
    [
      'connect-src',
      [
        "'self'",
        options.apiOrigin,
        ...clerk,
        ...CLERK_TELEMETRY,
        ...(options.sentryOrigin === null ? [] : [options.sentryOrigin]),
        ...options.storageOrigins,
      ],
    ],
    ['frame-src', ["'self'", CLERK_BOT_PROTECTION]],
    ['worker-src', ["'self'", 'blob:']],
    ['object-src', ["'none'"]],
    ['base-uri', ["'self'"]],
    ['form-action', ["'self'"]],
    ['frame-ancestors', ["'none'"]],
  ];
  const policy = directives.map(([name, sources]) => `${name} ${sources.join(' ')}`);
  if (!options.development) {
    policy.push('upgrade-insecure-requests');
  }
  return policy.join('; ');
}

/** 128 random bits, base64 — unguessable per response. */
export function createNonce(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return btoa(String.fromCharCode(...bytes));
}

/**
 * The Clerk Frontend API host encoded in a publishable key
 * (`pk_test_` + base64 of `<host>$`), or null when the key cannot be read.
 */
export function clerkFrontendApiFromKey(publishableKey: string): string | null {
  const encoded = publishableKey.replace(/^pk_(test|live)_/, '');
  // Checked up front so `atob` cannot throw: malformed input is a null, not an exception.
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(encoded) || encoded.length % 4 === 1) {
    return null;
  }
  const decoded = atob(encoded);
  return /^[a-z0-9.-]+\$$/i.test(decoded) ? decoded.slice(0, -1) : null;
}

/** The origin of a URL, or null for a missing or malformed one. */
export function originOf(url: string | undefined): string | null {
  if (url === undefined) {
    return null;
  }
  return URL.canParse(url) ? new URL(url).origin : null;
}
