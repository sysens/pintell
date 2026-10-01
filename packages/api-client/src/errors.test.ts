import { ensureError } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

import { jsonResponse, recordingFetch, type Responder } from './__fixtures__/http.js';
import { createApiClient } from './client.js';
import { ApiRequestError, parseRetryAfter } from './errors.js';

function clientFor(responder: Responder, getToken?: () => Promise<string | null>) {
  const { fetch } = recordingFetch(responder);
  return createApiClient({ baseUrl: 'https://api.test', fetch, ...(getToken ? { getToken } : {}) });
}

async function failureOf(call: Promise<object>): Promise<Error> {
  try {
    await call;
  } catch (error) {
    return ensureError(error);
  }
  throw new Error('Expected the call to fail');
}

async function apiFailureOf(call: Promise<object>): Promise<ApiRequestError> {
  const failure = await failureOf(call);
  if (!(failure instanceof ApiRequestError)) {
    throw new Error(`Expected ApiRequestError, got ${failure.name}`, { cause: failure });
  }
  return failure;
}

describe('error envelope mapping', () => {
  it('carries code, status, message, request id and field errors from the envelope', async () => {
    const client = clientFor(() =>
      jsonResponse(
        {
          error: {
            code: 'invalid',
            message: 'Validation failed.',
            status: 400,
            requestId: 'req-1',
            fields: [{ path: 'filters.deadlineTo', code: 'custom' }],
          },
        },
        { status: 400 },
      ),
    );
    const failure = await apiFailureOf(client.savedSearches.create({ name: 'x', filters: {} }));
    expect(failure).toMatchObject({
      code: 'invalid',
      status: 400,
      message: 'Validation failed.',
      requestId: 'req-1',
      fields: [{ path: 'filters.deadlineTo', code: 'custom' }],
      retryAfterSeconds: null,
    });
  });

  it('reads Retry-After when the envelope does not state it', async () => {
    const client = clientFor(() =>
      jsonResponse(
        { error: { code: 'throttled', message: 'Slow down.', status: 429 } },
        { status: 429, headers: { 'retry-after': '30' } },
      ),
    );
    const failure = await apiFailureOf(client.tenders.stats());
    expect(failure.code).toBe('throttled');
    expect(failure.retryAfterSeconds).toBe(30);
  });

  it('falls back to the status code for bodies that are not the envelope', async () => {
    const client = clientFor(
      () =>
        new Response('<html>Bad gateway</html>', {
          status: 502,
          statusText: 'Bad Gateway',
          headers: { 'x-request-id': 'edge-9' },
        }),
    );
    const failure = await apiFailureOf(client.tenders.stats());
    expect(failure).toMatchObject({
      code: 'service_unavailable',
      status: 502,
      message: 'HTTP 502 Bad Gateway',
      requestId: 'edge-9',
    });
    const unknownCode = clientFor(() =>
      jsonResponse({ error: { code: 'made_up', message: 'x', status: 404 } }, { status: 404 }),
    );
    expect((await apiFailureOf(unknownCode.tenders.get('OP1'))).code).toBe('not_found');
  });

  it('turns a response that breaks the contract into internal_error with the failing paths', async () => {
    const client = clientFor(() => jsonResponse({ status: 'ok', version: 1, checks: {} }));
    const failure = await apiFailureOf(client.health.ready());
    expect(failure.code).toBe('internal_error');
    expect(failure.status).toBe(200);
    expect(failure.fields.map((field) => field.path)).toContain('version');
  });
});

describe('failures without a response', () => {
  it('maps a network failure to service_unavailable with status 0', async () => {
    const client = clientFor(() => {
      throw new TypeError('fetch failed');
    });
    const failure = await apiFailureOf(client.tenders.stats());
    expect(failure.code).toBe('service_unavailable');
    expect(failure.status).toBe(0);
    expect(failure.cause).toBeInstanceOf(TypeError);
  });

  it('lets an abort reject with the abort error itself', async () => {
    const controller = new AbortController();
    controller.abort();
    const client = clientFor(() => jsonResponse({}));
    const failure = await failureOf(client.tenders.stats({ signal: controller.signal }));
    expect(failure).not.toBeInstanceOf(ApiRequestError);
    expect(failure.name).toBe('AbortError');
  });

  it('reports a token provider failure as not_authenticated', async () => {
    const client = clientFor(
      () => jsonResponse({}),
      () => Promise.reject(new Error('Clerk not loaded')),
    );
    const failure = await apiFailureOf(client.organization.me());
    expect(failure.code).toBe('not_authenticated');
    expect(failure.status).toBe(0);
  });
});

describe('parseRetryAfter', () => {
  it('reads delta-seconds and HTTP dates', () => {
    const now = Date.UTC(2026, 8, 24, 12, 0, 0);
    expect(parseRetryAfter('120', now)).toBe(120);
    expect(parseRetryAfter('Thu, 24 Sep 2026 12:00:45 GMT', now)).toBe(45);
    expect(parseRetryAfter('Thu, 24 Sep 2026 11:00:00 GMT', now)).toBe(0);
    expect(parseRetryAfter('soon', now)).toBeNull();
    expect(parseRetryAfter(null, now)).toBeNull();
  });
});
