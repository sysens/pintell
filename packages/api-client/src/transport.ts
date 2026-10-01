import { ensureError, type Locale } from '@pintell/contracts';
import type { z } from 'zod';

import {
  ApiRequestError,
  contractViolation,
  errorFromResponse,
  networkFailure,
  type ResponseContext,
} from './errors.js';
import { buildUrl, type QueryParams } from './query.js';

export interface ApiClientOptions {
  /** Origin, optionally with a path prefix, that the `/v1/...` routes are appended to. */
  baseUrl: string;
  /** Returns the Clerk session JWT, or null for an anonymous call. Called for every request. */
  getToken?: () => Promise<string | null>;
  /** Defaults to the global `fetch`; Next.js apps may pass a wrapper that adds cache options. */
  fetch?: typeof fetch;
  /** Sent as `Accept-Language`. A function is read per request, so a locale switch applies at once. */
  locale?: Locale | (() => Locale);
}

/** Per-call options accepted by every client method. */
export interface CallOptions {
  signal?: AbortSignal;
}

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export interface RequestSpec {
  method: HttpMethod;
  path: string;
  query?: QueryParams | undefined;
  /** Serialised as JSON. */
  body?: object | undefined;
  signal?: AbortSignal | undefined;
}

export interface Transport {
  /** Sends a request and validates the JSON response with `schema`. */
  json<S extends z.ZodType>(spec: RequestSpec, schema: S): Promise<z.output<S>>;
  /** Sends a request whose success carries no body (204). */
  empty(spec: RequestSpec): Promise<void>;
  /** Opens a `text/event-stream` response and hands over its body. */
  eventStream(spec: RequestSpec): Promise<OpenedStream>;
}

export interface OpenedStream {
  body: ReadableStream<Uint8Array>;
  context: ResponseContext;
}

function contextOf(response: Response): ResponseContext {
  return { status: response.status, requestId: response.headers.get('x-request-id') };
}

async function tokenFrom(getToken: ApiClientOptions['getToken']): Promise<string | null> {
  if (getToken === undefined) {
    return null;
  }
  try {
    return await getToken();
  } catch (error) {
    throw new ApiRequestError({
      code: 'not_authenticated',
      status: 0,
      message: 'The session token could not be obtained',
      cause: ensureError(error),
    });
  }
}

function decodeJson<S extends z.ZodType>(
  schema: S,
  text: string,
  context: ResponseContext,
): z.output<S> {
  let result: z.ZodSafeParseResult<z.output<S>>;
  try {
    result = schema.safeParse(JSON.parse(text));
  } catch (error) {
    throw contractViolation('The response body is not JSON', context, ensureError(error));
  }
  if (!result.success) {
    throw contractViolation('The response does not match the API contract', context, result.error);
  }
  return result.data;
}

export function createTransport(options: ApiClientOptions): Transport {
  const fetchImpl = options.fetch ?? fetch;
  const { baseUrl, getToken, locale } = options;

  async function send(spec: RequestSpec, accept: string): Promise<Response> {
    const headers = new Headers({ Accept: accept });
    const language = typeof locale === 'function' ? locale() : locale;
    if (language !== undefined) {
      headers.set('Accept-Language', language);
    }
    const token = await tokenFrom(getToken);
    if (token !== null && token !== '') {
      headers.set('Authorization', `Bearer ${token}`);
    }
    let body: string | undefined;
    if (spec.body !== undefined) {
      headers.set('Content-Type', 'application/json');
      body = JSON.stringify(spec.body);
    }
    let response: Response;
    try {
      response = await fetchImpl(buildUrl(baseUrl, spec.path, spec.query), {
        method: spec.method,
        headers,
        body,
        signal: spec.signal,
      });
    } catch (error) {
      throw networkFailure(ensureError(error), spec.signal);
    }
    if (!response.ok) {
      throw await errorFromResponse(response);
    }
    return response;
  }

  async function readText(response: Response, signal: AbortSignal | undefined): Promise<string> {
    try {
      return await response.text();
    } catch (error) {
      throw networkFailure(ensureError(error), signal);
    }
  }

  return {
    async json(spec, schema) {
      const response = await send(spec, 'application/json');
      const text = await readText(response, spec.signal);
      return decodeJson(schema, text, contextOf(response));
    },

    async empty(spec) {
      const response = await send(spec, 'application/json');
      // Release the connection even if a proxy attached a body to the 2xx.
      await response.body?.cancel();
    },

    async eventStream(spec) {
      const response = await send(spec, 'text/event-stream');
      const context = contextOf(response);
      const contentType = response.headers.get('content-type') ?? '';
      if (response.body === null || !contentType.toLowerCase().startsWith('text/event-stream')) {
        await response.body?.cancel();
        throw contractViolation(
          `Expected an event stream, received "${contentType}"`,
          context,
          new TypeError('Unexpected content type'),
        );
      }
      return { body: response.body, context };
    },
  };
}
