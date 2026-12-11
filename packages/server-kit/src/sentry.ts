import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';

import * as Sentry from '@sentry/node';

import {
  redactedMessages,
  redactQueryParams,
  redactUpstream,
  upstreamTerms,
} from './error-redaction.js';

export interface SentryConfig {
  /** Empty or absent: Sentry stays off and every call on the handle is a no-op. */
  readonly dsn?: string | undefined;
  readonly environment: string;
  readonly release?: string | undefined;
  /** Share of transactions traced (0–1); 0 reports errors only. */
  readonly tracesSampleRate?: number;
  /** The upstream feed's origin (IFI_BASE_URL): its address never reaches Sentry. */
  readonly upstreamUrl?: string | undefined;
}

export interface SentryHandle {
  readonly enabled: boolean;
  /** Sends buffered events before exit; resolves false when the timeout was hit. */
  flush(timeoutMs: number): Promise<boolean>;
}

const DISABLED: SentryHandle = {
  enabled: false,
  flush: () => Promise.resolve(true),
};

/**
 * Query values out of every exception of an event (the linked-errors integration
 * sends each cause as its own exception) and its message. Sentry reports an error
 * by its message, not its enumerable fields, so the messages are where the values
 * would reach it: each is matched to its redacted form from the original error's
 * chain, and anything else loses Drizzle's `params:` tail (see error-redaction.ts).
 * The upstream feed's address (`upstream`, see `upstreamTerms`) becomes `[upstream]`.
 */
export function redactSentryEvent(
  event: Sentry.ErrorEvent,
  hint?: Sentry.EventHint,
  upstream: readonly string[] = [],
): Sentry.ErrorEvent {
  const original = hint?.originalException;
  const known = original instanceof Error ? redactedMessages(original) : new Map<string, string>();
  const redact = (text: string): string =>
    redactUpstream(known.get(text) ?? redactQueryParams(text), upstream);
  for (const exception of event.exception?.values ?? []) {
    if (exception.value !== undefined) {
      exception.value = redact(exception.value);
    }
  }
  if (event.message !== undefined) {
    event.message = redact(event.message);
  }
  if (event.logentry?.message !== undefined) {
    event.logentry.message = redact(event.logentry.message);
  }
  return event;
}

/**
 * Console breadcrumbs carry whatever a library printed, query errors included;
 * HTTP ones the URL of each outgoing request, the upstream feed's among them.
 */
export function redactSentryBreadcrumb(
  breadcrumb: Sentry.Breadcrumb,
  upstream: readonly string[] = [],
): Sentry.Breadcrumb {
  if (breadcrumb.message !== undefined) {
    breadcrumb.message = redactUpstream(redactQueryParams(breadcrumb.message), upstream);
  }
  if (breadcrumb.data !== undefined && typeof breadcrumb.data.url === 'string') {
    breadcrumb.data.url = redactUpstream(breadcrumb.data.url, upstream);
  }
  return breadcrumb;
}

/**
 * The upstream feed's address as Sentry must not see it: `upstreamTerms`, plus
 * the addresses its host resolves to once DNS answers (a refused connection
 * names the address, not the host). Best effort: a failed lookup adds nothing.
 * shortcut: resolved once at start; restart after the upstream's address changes.
 */
function upstreamOf(baseUrl: string | undefined): readonly string[] {
  const terms = upstreamTerms(baseUrl);
  const hostname = baseUrl === undefined || terms.length === 0 ? '' : new URL(baseUrl).hostname;
  if (hostname !== '' && isIP(hostname) === 0 && !hostname.startsWith('[')) {
    void lookup(hostname, { all: true }).then(
      (found) => terms.push(...found.map(({ address }) => address)),
      () => undefined,
    );
  }
  return terms;
}

/**
 * Starts the Sentry Node SDK. Call it before the app imports anything it
 * should instrument (in ESM, from the module passed to `node --import`).
 *
 * Collection is narrowed on purpose: request bodies can carry uploaded tender
 * documents, model inputs and outputs carry vendors' questions and profiles,
 * cookies and auth headers carry sessions, and failed queries carry the values
 * bound to them. Errors, stack traces and timings are what Sentry is here for.
 */
export function initSentry(config: SentryConfig): SentryHandle {
  const dsn = config.dsn?.trim() ?? '';
  if (dsn === '') {
    return DISABLED;
  }
  const rate = config.tracesSampleRate ?? 0;
  if (!Number.isFinite(rate) || rate < 0 || rate > 1) {
    throw new RangeError('Sentry tracesSampleRate must be between 0 and 1.');
  }
  const upstream = upstreamOf(config.upstreamUrl);
  Sentry.init({
    dsn,
    environment: config.environment,
    release: config.release,
    tracesSampleRate: rate,
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: {
        request: { deny: ['authorization', 'cookie', 'x-api-key', 'svix-signature'] },
        response: { deny: ['set-cookie'] },
      },
      httpBodies: [],
      genAI: { inputs: false, outputs: false },
      databaseQueryData: false,
    },
    beforeSend: (event, hint) => redactSentryEvent(event, hint, upstream),
    beforeBreadcrumb: (breadcrumb) => redactSentryBreadcrumb(breadcrumb, upstream),
  });
  return { enabled: true, flush: (timeoutMs) => Sentry.flush(timeoutMs) };
}
