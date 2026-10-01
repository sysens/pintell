import { Reflector } from '@nestjs/core';
import { describe, expect, it, vi } from 'vitest';

import type { SessionVerification } from '../../infrastructure/clerk/session-verifier.js';
import { httpContext } from '../../testing/http-context.js';
import { AppError } from '../errors/app-error.js';
import { OptionalAuth, Public } from './auth.decorators.js';
import { ClerkAuthGuard, readBearer } from './clerk-auth.guard.js';
import type { Principal } from './principal.js';

const TOKEN = 'eyJhbGciOiJSUzI1NiJ9.eyJzdWIiOiJ1c2VyXzEifQ.c2lnbmF0dXJl';
const PRINCIPAL: Principal = {
  userId: 'user_1',
  sessionId: 'sess_1',
  organizationId: 'org_1',
  organizationRole: 'admin',
};

class TestController {
  required(this: void): void {
    return undefined;
  }

  @OptionalAuth()
  optional(this: void): void {
    return undefined;
  }

  @Public()
  open(this: void): void {
    return undefined;
  }
}

interface FakeRequest {
  headers: { authorization?: string };
  principal: Principal | null;
}

function setup(verification: SessionVerification = { status: 'valid', principal: PRINCIPAL }) {
  const verify = vi.fn((token: string) => {
    expect(token).toBe(TOKEN);
    return Promise.resolve(verification);
  });
  const assign = vi.fn();
  const record = vi.fn();
  const guard = new ClerkAuthGuard(new Reflector(), { verify }, { assign }, { record });
  const run = (handler: keyof TestController, authorization?: string) => {
    const request: FakeRequest = {
      headers: authorization === undefined ? {} : { authorization },
      principal: null,
    };
    const context = httpContext(request, TestController, TestController.prototype[handler]);
    return { request, result: guard.canActivate(context) };
  };
  return { verify, assign, record, run };
}

async function rejection(promise: Promise<boolean>): Promise<AppError> {
  const error = await promise.then(
    () => null,
    (caught: Error) => caught,
  );
  expect(error).toBeInstanceOf(AppError);
  return error instanceof AppError ? error : new AppError('internal_error', 500);
}

describe('ClerkAuthGuard', () => {
  it('requires a session by default', async () => {
    const { run, verify } = setup();
    const error = await rejection(run('required').result);
    expect(error).toMatchObject({ code: 'not_authenticated', status: 401 });
    expect(verify).not.toHaveBeenCalled();
  });

  it('attaches the verified principal and binds it to the request log', async () => {
    const { run, assign } = setup();
    const { request, result } = run('required', `Bearer ${TOKEN}`);
    await expect(result).resolves.toBe(true);
    expect(request.principal).toEqual(PRINCIPAL);
    expect(assign).toHaveBeenCalledWith({ userId: 'user_1', organizationId: 'org_1' });
  });

  it('notes a verified caller as seen, and nobody else', async () => {
    const { run, record } = setup();
    await run('required', `Bearer ${TOKEN}`).result;
    expect(record).toHaveBeenCalledExactlyOnceWith(PRINCIPAL);
    await run('optional').result;
    await run('open', `Bearer ${TOKEN}`).result;
    expect(record).toHaveBeenCalledTimes(1);
  });

  it('refuses an invalid token with authentication_failed', async () => {
    const { run } = setup({ status: 'invalid', reason: 'token-expired' });
    const error = await rejection(run('required', `Bearer ${TOKEN}`).result);
    expect(error).toMatchObject({ code: 'authentication_failed', status: 401 });
  });

  it('refuses a header that is not a bearer JWT without calling Clerk', async () => {
    const { run, verify } = setup();
    const error = await rejection(run('required', 'Basic dXNlcjpwYXNz').result);
    expect(error.code).toBe('authentication_failed');
    expect(verify).not.toHaveBeenCalled();
  });

  it('lets anonymous callers through optional routes with a null principal', async () => {
    const { run } = setup();
    const { request, result } = run('optional');
    await expect(result).resolves.toBe(true);
    expect(request.principal).toBeNull();
  });

  it('still rejects a bad token on an optional route, so clients refresh instead of degrading', async () => {
    const { run } = setup({ status: 'invalid', reason: 'token-expired' });
    const error = await rejection(run('optional', `Bearer ${TOKEN}`).result);
    expect(error.code).toBe('authentication_failed');
  });

  it('treats a pending session as signed out', async () => {
    const pending = setup({ status: 'pending' });
    const error = await rejection(pending.run('required', `Bearer ${TOKEN}`).result);
    expect(error.code).toBe('not_authenticated');
    const optional = pending.run('optional', `Bearer ${TOKEN}`);
    await expect(optional.result).resolves.toBe(true);
    expect(optional.request.principal).toBeNull();
  });

  it('does not read the Authorization header on public routes', async () => {
    const { run, verify } = setup();
    await expect(run('open', 'garbage').result).resolves.toBe(true);
    expect(verify).not.toHaveBeenCalled();
  });
});

describe('readBearer', () => {
  it('accepts a case-insensitive Bearer scheme with a three-part token', () => {
    expect(readBearer(`bearer ${TOKEN}`)).toEqual({ kind: 'bearer', token: TOKEN });
  });

  it('distinguishes an absent header from a malformed one', () => {
    expect(readBearer(undefined)).toEqual({ kind: 'absent' });
    expect(readBearer('   ')).toEqual({ kind: 'absent' });
    expect(readBearer('Bearer not-a-jwt')).toEqual({ kind: 'malformed' });
    expect(readBearer(`Bearer ${'a'.repeat(9000)}.b.c`)).toEqual({ kind: 'malformed' });
  });
});
