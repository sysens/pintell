import { NotFoundException, PayloadTooLargeException } from '@nestjs/common';
import { ThrottlerException } from '@nestjs/throttler';
import { AuthzUnavailableError } from '@pintell/authz';
import { apiErrorSchema } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';

import { AppError } from './app-error.js';
import { toErrorResponse } from './error-response.js';
import { RequestValidationError, toFieldErrors } from './request-validation.js';

const REQUEST_ID = '0190a5f4-7b2c-7d3e-8f41-2a6b9c0d1e2f';

function mapped(error: Error) {
  const response = toErrorResponse(error, REQUEST_ID);
  // Every body must be the contracts envelope, whatever was thrown.
  expect(apiErrorSchema.parse(response.body)).toEqual(response.body);
  return response;
}

describe('toErrorResponse', () => {
  it('sends an AppError with its own code, message and retry hint', () => {
    const response = mapped(
      new AppError('quota_exhausted', 429, undefined, { retryAfterSeconds: 3600 }),
    );
    expect(response.status).toBe(429);
    expect(response.severity).toBe('expected');
    expect(response.body.error).toEqual({
      code: 'quota_exhausted',
      message: 'Your organization has used its monthly allowance.',
      status: 429,
      requestId: REQUEST_ID,
      retryAfterSeconds: 3600,
    });
  });

  it('maps schema validation failures to 400 invalid with field paths and issue codes', () => {
    const result = z
      .object({ name: z.string().min(1), items: z.array(z.number()) })
      .safeParse({ name: '', items: [1, 'x'] });
    expect(result.success).toBe(false);
    const issues = result.success ? [] : result.error.issues;
    const response = mapped(new RequestValidationError(toFieldErrors(issues)));
    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('invalid');
    expect(response.body.error.fields).toEqual([
      { path: 'name', code: 'too_small' },
      { path: 'items.1', code: 'invalid_type' },
    ]);
  });

  it('answers 503 for an authorization outage and never leaks the cause', () => {
    const outage = new AuthzUnavailableError('check', 'timeout', 4, {
      cause: new Error('deadline exceeded talking to 10.0.0.7:3478'),
    });
    const response = mapped(outage);
    expect(response.status).toBe(503);
    expect(response.body.error.code).toBe('service_unavailable');
    expect(response.body.error.retryAfterSeconds).toBe(5);
    expect(JSON.stringify(response.body)).not.toContain('10.0.0.7');
    expect(response.severity).toBe('degraded');
  });

  it('reports a rejected authorization request as a bug, still as 503', () => {
    const rejected = new AuthzUnavailableError('check', 'rejected', 3, {
      cause: new Error('unknown permission'),
    });
    expect(mapped(rejected)).toMatchObject({ status: 503, severity: 'unexpected' });
  });

  it('maps throttling to 429 throttled', () => {
    expect(mapped(new ThrottlerException()).body.error.code).toBe('throttled');
  });

  it('maps Nest HTTP exceptions by status with the fallback message', () => {
    const notFound = mapped(new NotFoundException('Cannot GET /v1/secret-internal-route'));
    expect(notFound.body.error).toMatchObject({ code: 'not_found', status: 404 });
    expect(notFound.body.error.message).not.toContain('secret-internal-route');
    expect(mapped(new PayloadTooLargeException()).body.error.code).toBe('payload_too_large');
  });

  it('maps a malformed JSON body to 400 parse_error', () => {
    const syntax = Object.assign(new SyntaxError('Unexpected token } in JSON'), {
      statusCode: 400,
    });
    expect(mapped(syntax).body.error).toMatchObject({ code: 'parse_error', status: 400 });
  });

  it('maps a handler timeout to 503, logged as degraded rather than reported as a bug', () => {
    const timeout = Object.assign(new Error("Request timed out after 30000 ms on route '/v1/x'"), {
      code: 'FST_ERR_HANDLER_TIMEOUT',
      statusCode: 503,
    });
    expect(mapped(timeout)).toMatchObject({
      status: 503,
      severity: 'degraded',
      body: { error: { code: 'service_unavailable', status: 503 } },
    });
    // Only Fastify's own 503 is trusted; anything else with a 5xx status is still a bug.
    const foreign = Object.assign(new Error('upstream said 503'), { statusCode: 503 });
    expect(mapped(foreign)).toMatchObject({ status: 500, severity: 'unexpected' });
    const fastifyBug = Object.assign(new Error('serializer failed'), {
      code: 'FST_ERR_FAILED_ERROR_SERIALIZATION',
      statusCode: 500,
    });
    expect(mapped(fastifyBug)).toMatchObject({ status: 500, severity: 'unexpected' });
  });

  it('maps a query stopped by the statement timeout to 503 with a retry hint', () => {
    const canceled = Object.assign(new Error('canceling statement due to statement timeout'), {
      code: '57014',
    });
    const wrapped = new Error('Failed query: select 1\nparams: ', { cause: canceled });
    expect(mapped(wrapped)).toMatchObject({
      status: 503,
      severity: 'degraded',
      body: { error: { code: 'service_unavailable', retryAfterSeconds: 5 } },
    });
  });

  it('hides unknown failures behind 500 internal_error', () => {
    const response = mapped(new TypeError("Cannot read properties of undefined (reading 'id')"));
    expect(response.status).toBe(500);
    expect(response.severity).toBe('unexpected');
    expect(response.body.error).toEqual({
      code: 'internal_error',
      message: 'An unexpected error occurred.',
      status: 500,
      requestId: REQUEST_ID,
    });
  });

  it('rejects impossible AppError statuses at the throw site', () => {
    expect(() => new AppError('invalid', 200)).toThrow(RangeError);
    expect(() => new AppError('throttled', 429, undefined, { retryAfterSeconds: -1 })).toThrow(
      RangeError,
    );
  });
});
