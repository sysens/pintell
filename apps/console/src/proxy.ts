import { clerkMiddleware } from '@clerk/nextjs/server';
import { NextResponse, type NextRequest } from 'next/server';

import { publicEnv } from './env';
import { SIGN_IN_PATH } from './lib/access/paths';
import {
  buildContentSecurityPolicy,
  clerkFrontendApiFromKey,
  createNonce,
  originOf,
} from './lib/security/csp';

const apiOrigin = originOf(publicEnv.apiUrl) ?? publicEnv.apiUrl;
const clerkFrontendApi = clerkFrontendApiFromKey(publicEnv.clerkPublishableKey);
const sentryOrigin = originOf(publicEnv.sentryDsn);
const storageOrigins = publicEnv.storageOrigins.flatMap((url) => originOf(url) ?? []);

/**
 * Attaches a nonce-based CSP to the request (Next reads the nonce from it and stamps its
 * own scripts; `ClerkProvider dynamic` and next-themes read `x-nonce`) and to the response.
 */
function withContentSecurityPolicy(request: NextRequest): NextResponse {
  const nonce = createNonce();
  const policy = buildContentSecurityPolicy({
    nonce,
    apiOrigin,
    clerkFrontendApi,
    sentryOrigin,
    storageOrigins,
    development: process.env.NODE_ENV === 'development',
  });
  const headers = new Headers(request.headers);
  headers.set('x-nonce', nonce);
  headers.set('Content-Security-Policy', policy);
  const response = NextResponse.next({ request: { headers } });
  response.headers.set('Content-Security-Policy', policy);
  return response;
}

/**
 * Clerk session handling and the CSP for every request except the health check. Access is
 * enforced where the data is read, as Clerk recommends over path matching: every console
 * page and layout calls `auth.protect()` (through `loadConsoleAccess`, which also reads the
 * operator's Permify modules), so a route cannot be left unprotected by a matcher that
 * diverges from Next's routing. The sign-in page is the only page that skips it.
 */
export default clerkMiddleware((_auth, request) => withContentSecurityPolicy(request), {
  signInUrl: SIGN_IN_PATH,
});

export const config = {
  matcher: [
    // Everything except Next internals, static files and the health check, which must
    // answer the orchestrator without a session. A path is a file only when it ends in a
    // known extension (`$`): an id with dots in it (`/notices/WB.css.1`) is a page.
    '/((?!_next|api/health|[^?]*\\.(?:html?|css|js|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest|txt)$).*)',
    // Clerk's Frontend API proxy path, listed on its own so the static-file
    // exclusion above cannot drop clerk-js bundles when the proxy is enabled.
    '/__clerk/:path*',
  ],
};
