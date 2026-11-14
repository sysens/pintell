import { constants as zlib } from 'node:zlib';

import fastifyCompress from '@fastify/compress';
import fastifyCors from '@fastify/cors';
import fastifyHelmet from '@fastify/helmet';
import type { FastifyAdapter, NestFastifyApplication } from '@nestjs/platform-fastify';
import { API_PREFIX } from '@pintell/contracts';
import type { FastifyInstance, RawServerDefault } from 'fastify';

import { AppError } from '../common/errors/app-error.js';
import { isPrivateAddress } from '../common/rate-limit/rate-limit.policies.js';
import type { ApiConfig } from '../config/api-config.js';
import { ModelRuntime } from '../modules/models/model-runtime.js';
import { REQUEST_ID_HEADER, resolveRequestId } from './request-id.js';

type AdapterOptions = NonNullable<ConstructorParameters<typeof FastifyAdapter>[0]>;

/**
 * JSON only, 1 MiB. Files never pass through the API (browsers upload straight to
 * R2 with a presigned PUT), so anything larger is a mistake or an attack.
 */
export const JSON_BODY_LIMIT_BYTES = 1_048_576;

/** A sealed webhook body (`application/jose`); the aggregator's own request cap is 64 KiB. */
export const JOSE_MEDIA_TYPE = 'application/jose';
export const JOSE_BODY_LIMIT_BYTES = 65_536;

/**
 * A handler that has not answered in 30 s gets a 503 and its `request.signal`
 * aborts, so a stuck dependency cannot pin sockets indefinitely. Streams opt out by
 * hijacking the reply, which clears the timer.
 *
 * Measured on Fastify 5.12 / Node 24: the timer is also cleared when the request
 * stream emits `close`, which Node does as soon as a request body has been read,
 * so today the timeout only governs requests without a body (GET, HEAD, DELETE).
 */
export const HANDLER_TIMEOUT_MS = 30_000;
/**
 * What a `waitsForModel` route gets on top of the model call's own timeout:
 * retrieval before the call and storing the answer after it.
 */
export const MODEL_ROUTE_MARGIN_MS = 30_000;
/** Slow-loris guard: the whole request (headers and body) must arrive within this. */
const REQUEST_TIMEOUT_MS = 30_000;

/**
 * Which `X-Forwarded-For` entries to believe. Fastify 5 ignores a bare hop count,
 * because it cannot tell a proxy from a client that forged the header. Here the
 * immediate peer must be on a private network (our reverse proxy), and then
 * `hops` proxies in total are trusted — so `request.ip` is the real client address
 * for rate limiting and audit, and a direct caller cannot spoof it.
 */
export function trustedProxies(hops: number): (address: string, hop: number) => boolean {
  return (address, hop) => hop < hops && (hop > 0 || isPrivateAddress(address));
}

export function fastifyAdapterOptions(config: ApiConfig): AdapterOptions {
  return {
    trustProxy: trustedProxies(config.http.trustedProxyHops),
    bodyLimit: JSON_BODY_LIMIT_BYTES,
    handlerTimeout: HANDLER_TIMEOUT_MS,
    requestTimeout: REQUEST_TIMEOUT_MS,
    genReqId: (request) => resolveRequestId(request.headers[REQUEST_ID_HEADER]),
    // Request logging is done by nestjs-pino with the shared redaction rules.
    logger: false,
    // Percent-encoded upstream ids (`:` → `%3A`) can be three times their length.
    routerOptions: { maxParamLength: 256 },
  };
}

/**
 * Gives `@RouteConfig({ waitsForModel: true })` routes a handler timeout that fits
 * the model call they wait for, so the default cannot answer 503 while the call it
 * started is still running (and billing). Must run before Nest registers routes.
 */
export function applyRouteTimeouts(fastify: FastifyInstance, modelTimeoutMs: number): void {
  fastify.addHook('onRoute', (route) => {
    if (route.config?.waitsForModel === true) {
      route.handlerTimeout = Math.max(HANDLER_TIMEOUT_MS, modelTimeoutMs + MODEL_ROUTE_MARGIN_MS);
    }
  });
}

/** Only JSON is compressed; `text/event-stream` must never be buffered by a compressor. */
const COMPRESSIBLE = /^application\/(?:[\w.+-]+\+)?json(?:;|$)/;

/**
 * Transport-level setup shared by `bootstrap()` and the HTTP tests: route timeouts,
 * security headers, CORS, compression, the JSON parser and the `/v1` prefix.
 */
export async function configureApp(app: NestFastifyApplication, config: ApiConfig): Promise<void> {
  const fastify = app.getHttpAdapter().getInstance();
  fastify.decorateRequest('principal', null);
  applyRouteTimeouts(fastify, app.get(ModelRuntime).config.timeoutMs);
  fastify.addHook('onRequest', (request, reply, done) => {
    void reply.header(REQUEST_ID_HEADER, request.id);
    done();
  });

  // One JSON parser for the whole API. The raw bytes are kept only where a route
  // asks for them (`@RouteConfig({ rawBody: true })`), instead of doubling the memory
  // of every request body as Nest's global `rawBody` option would.
  const parseJson = fastify.getDefaultJsonParser('error', 'error');
  app.useBodyParser<RawServerDefault>(
    'application/json',
    { bodyLimit: JSON_BODY_LIMIT_BYTES },
    (request, body, done) => {
      if (request.routeOptions.config.rawBody === true) {
        request.rawBody = body;
      }
      void parseJson(request, body.toString('utf8'), (error, value) => {
        // Malformed or empty JSON (and prototype-poisoning attempts) become the
        // contract's `parse_error`; Fastify would otherwise surface a generic 400.
        done(error === null ? null : new AppError('parse_error', 400), value);
      });
    },
  );
  // A sealed IFI Aggregator webhook (docs/MIRROR.md) is compact JWE text. Only a
  // route that opts in (`@RouteConfig({ joseBody: true })`) takes it, and never
  // more than a webhook can be: anything larger is refused before it is read.
  app.useBodyParser<RawServerDefault>(
    JOSE_MEDIA_TYPE,
    { bodyLimit: JOSE_BODY_LIMIT_BYTES },
    (request, body, done) => {
      if (request.routeOptions.config.joseBody !== true) {
        done(new AppError('unsupported_media_type', 415), undefined);
        return;
      }
      request.rawBody = body;
      done(null, body.toString('utf8'));
    },
  );
  // Plain-text bodies are never valid input here; refusing them (415) keeps every
  // mutating request on the JSON path.
  fastify.removeContentTypeParser('text/plain');

  await app.register(fastifyHelmet, {
    // A JSON API renders no documents, so a CSP has nothing to protect.
    contentSecurityPolicy: false,
    // The web app and console live on sibling subdomains of the same site.
    crossOriginResourcePolicy: { policy: 'same-site' },
    strictTransportSecurity:
      config.nodeEnv === 'production' ? { maxAge: 31_536_000, includeSubDomains: true } : false,
  });

  if (config.http.corsOrigins.length > 0) {
    await app.register(fastifyCors, {
      origin: [...config.http.corsOrigins],
      // Sessions travel as Bearer tokens, never cookies.
      credentials: false,
      methods: ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE'],
      allowedHeaders: [
        'authorization',
        'content-type',
        'accept',
        'accept-language',
        REQUEST_ID_HEADER,
        'last-event-id',
      ],
      exposedHeaders: [
        REQUEST_ID_HEADER,
        'retry-after',
        'x-ratelimit-limit',
        'x-ratelimit-remaining',
        'x-ratelimit-reset',
      ],
      maxAge: 600,
      strictPreflight: true,
    });
  }

  await app.register(fastifyCompress, {
    global: true,
    threshold: 1024,
    encodings: ['br', 'gzip'],
    customTypes: COMPRESSIBLE,
    // Quality 11 (the default) costs tens of milliseconds per response; 4 keeps most
    // of the gain for dynamic JSON at a fraction of the CPU.
    brotliOptions: { params: { [zlib.BROTLI_PARAM_QUALITY]: 4 } },
  });

  app.setGlobalPrefix(API_PREFIX.slice(1));
}
