import { clerkMiddleware } from '@clerk/nextjs/server';
import createIntlMiddleware from 'next-intl/middleware';
import { NextResponse, type NextRequest } from 'next/server';

import { buildContentSecurityPolicy, createNonce } from '@/config/csp';
import { clientEnv } from '@/env/client';
import { clerkFrontendApiHost, sentryIngestOrigin } from '@/env/shared';
import { siteClosed } from '@/env/site-gate';
import { routing } from '@/i18n/routing';
import { anonymousRedirectFor } from '@/lib/auth/member-routes';

const handleI18nRouting = createIntlMiddleware(routing);

const OVERRIDE_HEADERS = 'x-middleware-override-headers';
const REQUEST_HEADER_PREFIX = 'x-middleware-request-';

/**
 * Adds headers to the request the page renders with, on top of whatever the
 * i18n middleware already forwarded. Next.js reads the CSP nonce from the
 * request's `Content-Security-Policy` header and stamps it on its own scripts.
 */
function forwardRequestHeaders(
  response: NextResponse,
  request: NextRequest,
  added: Readonly<Record<string, string>>,
): void {
  if (response.headers.get(OVERRIDE_HEADERS) === null) {
    response.headers.set(OVERRIDE_HEADERS, [...request.headers.keys()].join(','));
    request.headers.forEach((value, key) => {
      response.headers.set(`${REQUEST_HEADER_PREFIX}${key}`, value);
    });
  }
  for (const [key, value] of Object.entries(added)) {
    response.headers.set(
      OVERRIDE_HEADERS,
      `${response.headers.get(OVERRIDE_HEADERS) ?? ''},${key}`,
    );
    response.headers.set(`${REQUEST_HEADER_PREFIX}${key}`, value);
  }
}

const cspSources = {
  development: process.env.NODE_ENV === 'development',
  apiOrigin: new URL(clientEnv.NEXT_PUBLIC_API_URL).origin,
  clerkFrontendApi: clerkFrontendApiHost(clientEnv.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY),
  sentryOrigin: sentryIngestOrigin(clientEnv.NEXT_PUBLIC_SENTRY_DSN),
  posthogHost:
    clientEnv.NEXT_PUBLIC_POSTHOG_KEY === undefined ? null : clientEnv.NEXT_PUBLIC_POSTHOG_HOST,
  storageOrigin: clientEnv.NEXT_PUBLIC_STORAGE_ORIGIN ?? null,
};

/**
 * Runs before every page: Clerk authenticates the request, anonymous visitors
 * of member pages are sent to sign-in (on a closed site, `SITE_CLOSED`, every
 * page but the welcome page and sign-in sends them to the welcome page),
 * next-intl resolves the `/<locale>` prefix (redirecting unprefixed paths),
 * and the response gets a CSP with a fresh nonce. API routes pass through with
 * Clerk only.
 */
export default clerkMiddleware(async (auth, request) => {
  const { pathname, search } = request.nextUrl;
  if (pathname.startsWith('/api/')) {
    return NextResponse.next();
  }

  const anonymous = anonymousRedirectFor(pathname, search, siteClosed());
  if (anonymous !== null) {
    const session = await auth({ treatPendingAsSignedOut: false });
    if (!session.isAuthenticated) {
      return NextResponse.redirect(new URL(anonymous, request.url));
    }
  }

  const response = handleI18nRouting(request);
  const nonce = createNonce();
  const policy = buildContentSecurityPolicy({ ...cspSources, nonce });
  response.headers.set('Content-Security-Policy', policy);
  forwardRequestHeaders(response, request, { 'content-security-policy': policy, 'x-nonce': nonce });
  return response;
});

export const config = {
  matcher: [
    // Everything except Next internals, the health check (it must answer even
    // when Clerk is unreachable), generated icons and static files. Tender ids
    // may contain dots, so a path is a file only when it ends in a known
    // extension (`$`): `/en/tenders/WB.map.1/…` is a page and needs Clerk and a CSP.
    '/((?!_next|_vercel|api/health|icon|apple-icon|[^?]*\\.(?:html?|css|js|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest|txt|xml|map)$).*)',
    // Clerk's Frontend API proxy path, listed on its own so the static-file
    // exclusion above cannot drop clerk-js bundles when the proxy is enabled.
    '/__clerk/:path*',
  ],
};
