import { Writable } from 'node:stream';

import type { ErrorEvent } from '@sentry/node';
import { stdSerializers } from 'pino';
import { describe, expect, it } from 'vitest';

import { redactError, redactQueryParams, upstreamTerms } from './error-redaction.js';
import { createLogger } from './logger.js';
import { redactSentryBreadcrumb, redactSentryEvent } from './sentry.js';

/** drizzle-orm 0.45's `DrizzleQueryError`, field for field. */
class DrizzleQueryError extends Error {
  constructor(
    readonly query: string,
    readonly params: string[],
    cause?: Error,
  ) {
    super(`Failed query: ${query}\nparams: ${params.join(',')}`);
    this.cause = cause;
    Error.captureStackTrace(this, DrizzleQueryError);
  }
}

/** postgres.js's `PostgresError`: the server's fields assigned onto the error. */
class PostgresError extends Error {
  constructor(fields: Record<string, string>) {
    super(fields.message);
    this.name = 'PostgresError';
    Object.assign(this, fields);
  }
}

const EMAIL = 'jane.doe@example.com';
const PHONE = '+998901234567';

function failedInsert(): DrizzleQueryError {
  const unique = new PostgresError({
    message: 'duplicate key value violates unique constraint "users_email_key"',
    code: '23505',
    detail: `Key (email)=(${EMAIL}) already exists.`,
    constraint_name: 'users_email_key',
  });
  return new DrizzleQueryError(
    'insert into "users" ("email", "phone") values ($1, $2)',
    [EMAIL, PHONE],
    unique,
  );
}

function leaks(text: string): boolean {
  return text.includes(EMAIL) || text.includes(PHONE);
}

describe('redactError', () => {
  it('drops bound values from the message, stack, fields and causes, and keeps the rest', () => {
    const original = failedInsert();
    const redacted = redactError(original);
    expect(redacted).toBeInstanceOf(DrizzleQueryError);
    expect(redacted.message).toBe(
      'Failed query: insert into "users" ("email", "phone") values ($1, $2)\nparams: [redacted]',
    );
    expect(leaks(redacted.stack ?? '')).toBe(false);
    expect(redacted.stack).toContain('error-redaction.test');
    expect(Object.hasOwn(redacted, 'params')).toBe(false);
    expect(redacted).toMatchObject({ query: original.query });
    const cause = redacted.cause;
    expect(cause).toBeInstanceOf(PostgresError);
    expect(cause).toMatchObject({ code: '23505', constraint_name: 'users_email_key' });
    expect(cause instanceof Error && Object.hasOwn(cause, 'detail')).toBe(false);
    // The thrown error itself is left as it was.
    expect(original.params).toEqual([EMAIL, PHONE]);
  });

  it('blanks the input a Postgres data exception quotes, and nothing in other messages', () => {
    const cast = new PostgresError({
      message: `invalid input syntax for type integer: "${EMAIL}"`,
      code: '22P02',
    });
    const redacted = redactError(new DrizzleQueryError('select $1::int', [EMAIL], cast));
    expect(redacted.cause).toMatchObject({
      message: 'invalid input syntax for type integer: "[redacted]"',
    });
    expect(leaks(String(redacted.cause instanceof Error ? redacted.cause.stack : ''))).toBe(false);
    const unique = redactError(failedInsert()).cause;
    expect(unique).toMatchObject({
      message: 'duplicate key value violates unique constraint "users_email_key"',
    });
  });

  it('returns an error with nothing to hide unchanged', () => {
    const plain = new Error('upstream answered 503', { cause: new Error('socket hang up') });
    expect(redactError(plain)).toBe(plain);
  });

  it('keeps SQL that looks like a replacement pattern intact', () => {
    const error = new DrizzleQueryError("select '$&' where a = $1", ['secret']);
    expect(redactError(error).stack).toContain("select '$&' where a = $1\nparams: [redacted]");
    expect(redactQueryParams('no params here')).toBe('no params here');
  });
});

function capture(): { stream: Writable; text: () => string } {
  const chunks: string[] = [];
  const stream = new Writable({
    write(chunk: Buffer, _encoding, done) {
      chunks.push(chunk.toString('utf8'));
      done();
    },
  });
  return { stream, text: () => chunks.join('') };
}

describe('logged query errors', () => {
  it('never write the values, however the error is logged', () => {
    const { stream, text } = capture();
    const logger = createLogger({ service: 'api', level: 'info', destination: stream });
    // pino-http's request loggers are children with pino's own `err` serializer.
    const request = logger.child({ reqId: 'r1' }, { serializers: { err: stdSerializers.err } });
    logger.error({ err: failedInsert() }, 'request failed unexpectedly');
    logger.error(failedInsert());
    request.warn({ error: failedInsert(), requestId: 'r1' }, 'request failed on a dependency');
    request.error(failedInsert().message);
    const output = text();
    expect(output.split('\n').filter((line) => line !== '')).toHaveLength(4);
    expect(leaks(output)).toBe(false);
    expect(output).toContain('users_email_key');
    expect(output).toContain('params: [redacted]');
  });
});

describe('Sentry events', () => {
  it('lose the values in every exception, the message and breadcrumbs', () => {
    const cast = new PostgresError({
      message: `invalid input syntax for type integer: "${EMAIL}"`,
      code: '22P02',
    });
    const error = new DrizzleQueryError('select $1::int', [EMAIL, PHONE], cast);
    // As the linked-errors integration builds it: one exception per error of the chain.
    const event: ErrorEvent = {
      type: undefined,
      message: error.message,
      exception: {
        values: [
          { type: 'PostgresError', value: cast.message },
          { type: 'Error', value: error.message },
        ],
      },
    };
    const redacted = redactSentryEvent(event, { originalException: error });
    expect(leaks(JSON.stringify(redacted))).toBe(false);
    expect(redacted.exception?.values?.[0]?.value).toBe(
      'invalid input syntax for type integer: "[redacted]"',
    );
    // Without the original error, Drizzle's tail still goes.
    const bare = redactSentryEvent({
      type: undefined,
      exception: { values: [{ value: error.message }] },
    });
    expect(leaks(JSON.stringify(bare))).toBe(false);
    expect(leaks(redactSentryBreadcrumb({ message: error.message }).message ?? '')).toBe(false);
  });
});

describe('the upstream feed in Sentry', () => {
  const BASE = 'https://feed.example.com';
  // As initSentry builds them: no resolved address, `redactUpstream` drops every IP.
  const upstream = upstreamTerms(BASE);

  it('spells the origin, the host and the hostname, longest first, and only for http(s)', () => {
    expect(upstreamTerms(BASE)).toEqual([BASE, 'feed.example.com']);
    expect(upstreamTerms('http://localhost:8080')).toEqual([
      'http://localhost:8080',
      'localhost:8080',
      'localhost',
    ]);
    expect(upstreamTerms(undefined)).toEqual([]);
    expect(upstreamTerms('not a url')).toEqual([]);
    expect(upstreamTerms('file:///etc/hosts')).toEqual([]);
  });

  it('replaces its address in messages, exception values and breadcrumbs', () => {
    const event: ErrorEvent = {
      type: undefined,
      message: `GET ${BASE}/v1/changes failed`,
      exception: {
        values: [
          { type: 'Error', value: 'upstream unreachable after 4 attempts' },
          { type: 'Error', value: 'getaddrinfo ENOTFOUND feed.example.com' },
          { type: 'Error', value: 'connect ECONNREFUSED 203.0.113.7:443' },
        ],
      },
    };
    const redacted = redactSentryEvent(event, undefined, upstream);
    expect(redacted.message).toBe('GET [upstream]/v1/changes failed');
    expect(redacted.exception?.values?.map((value) => value.value)).toEqual([
      'upstream unreachable after 4 attempts',
      'getaddrinfo ENOTFOUND [upstream]',
      'connect ECONNREFUSED [ip]:443',
    ]);
    const http = redactSentryBreadcrumb(
      { category: 'http', data: { url: `${BASE}/v1/changes?after=7`, method: 'GET' } },
      upstream,
    );
    expect(http.data).toEqual({ url: '[upstream]/v1/changes?after=7', method: 'GET' });
    const printed = redactSentryBreadcrumb({ message: `retrying ${BASE}/oauth/token` }, upstream);
    expect(printed.message).toBe('retrying [upstream]/oauth/token');
    // Other hosts are untouched: they say which bank answered.
    const bank = redactSentryBreadcrumb(
      { data: { url: 'https://search.worldbank.org/api' } },
      upstream,
    );
    expect(bank.data?.url).toBe('https://search.worldbank.org/api');
  });

  it('drops any address a DNS-named upstream was dialled at, whenever DNS changed it', () => {
    const said = (value: string): string | undefined =>
      redactSentryEvent(
        { type: undefined, exception: { values: [{ value }] } },
        undefined,
        upstream,
      ).exception?.values?.[0]?.value;
    expect(said('connect ETIMEDOUT 198.51.100.24:443')).toBe('connect ETIMEDOUT [ip]:443');
    expect(said('connect ECONNREFUSED 2001:db8::7:443')).toBe('connect ECONNREFUSED [ip]');
    expect(said('connect ECONNREFUSED 2001:db8::')).toBe('connect ECONNREFUSED [ip]');
    expect(said('connect ECONNREFUSED 2001:db8:::443')).toBe('connect ECONNREFUSED [ip]:443');
    expect(said('connect ECONNREFUSED ::ffff:198.51.100.24:443')).toBe(
      'connect ECONNREFUSED [ip]:443',
    );
    expect(said('fetch https://[2001:db8::7]/v1 failed, peer=198.51.100.24')).toBe(
      'fetch https://[[ip]]/v1 failed, peer=[ip]',
    );
    expect(said('address:198.51.100.24')).toBe('address:[ip]');
    const printed = redactSentryBreadcrumb({ message: 'socket hang up 198.51.100.24' }, upstream);
    expect(printed.message).toBe('socket hang up [ip]');
    // Times, versions with fewer parts, C++-style names and hashes are not addresses.
    for (const kept of ['at 12:30:45', 'node v24.11.1', 'Foo::bar failed', 'sha deadbeef:cafe']) {
      expect(said(kept)).toBe(kept);
    }
  });
});
