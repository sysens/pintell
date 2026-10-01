import { Reflector } from '@nestjs/core';
import type { FastifyRequest } from 'fastify';
import { describe, expect, it } from 'vitest';

import { trustedProxies } from '../../http/configure-app.js';
import { httpContext } from '../../testing/http-context.js';
import type { Principal } from '../auth/principal.js';
import {
  isPrivateAddress,
  RateLimit,
  rateLimitKey,
  rateLimitTracker,
  resolvePolicy,
  SkipRateLimit,
} from './rate-limit.policies.js';

const principal: Principal = {
  userId: 'user_1',
  sessionId: 'sess_1',
  organizationId: null,
  organizationRole: null,
};

class Routes {
  plain(this: void): void {
    return undefined;
  }

  @RateLimit('chat')
  stream(this: void): void {
    return undefined;
  }

  @SkipRateLimit()
  probe(this: void): void {
    return undefined;
  }
}

function request(ip: string, caller: Principal | null): FastifyRequest {
  // Only the two fields the policy code reads are needed.
  const fake: Pick<FastifyRequest, 'ip' | 'principal'> = { ip, principal: caller };
  return fake as FastifyRequest;
}

describe('resolvePolicy', () => {
  const reflector = new Reflector();
  const policyOf = (handler: Routes[keyof Routes], caller: Principal | null) =>
    resolvePolicy(reflector, httpContext(request('203.0.113.9', caller), Routes, handler));

  it('counts anonymous callers against default and signed-in ones against member', () => {
    expect(policyOf(Routes.prototype.plain, null)).toBe('default');
    expect(policyOf(Routes.prototype.plain, principal)).toBe('member');
  });

  it('honours a declared policy or opt-out', () => {
    expect(policyOf(Routes.prototype.stream, principal)).toBe('chat');
    expect(policyOf(Routes.prototype.probe, null)).toBe('skip');
  });
});

describe('rate-limit trackers', () => {
  it('tracks users by id and anonymous callers by address, IPv6 by /64', () => {
    expect(rateLimitTracker(request('203.0.113.9', principal))).toBe('user:user_1');
    expect(rateLimitTracker(request('203.0.113.9', null))).toBe('ip:203.0.113.9');
    expect(rateLimitTracker(request('2001:db8:1:2:aaaa::1', null))).toBe(
      rateLimitTracker(request('2001:db8:1:2:bbbb::7', null)),
    );
  });

  it('hashes the tracker into a per-policy key', () => {
    const key = rateLimitKey('default', 'ip:203.0.113.9');
    expect(key).toMatch(/^default:[0-9a-f]{32}$/);
    expect(key).not.toContain('203.0.113.9');
  });
});

describe('isPrivateAddress', () => {
  it.each([
    '10.1.2.3',
    '172.20.0.5',
    '192.168.1.1',
    '127.0.0.1',
    '::1',
    'fd00::5',
    '::ffff:10.0.0.1',
  ])('treats %s as internal', (address) => {
    expect(isPrivateAddress(address)).toBe(true);
  });

  it.each(['8.8.8.8', '172.32.0.1', '2001:db8::1', '::ffff:1.1.1.1', 'not-an-ip'])(
    'treats %s as public',
    (address) => {
      expect(isPrivateAddress(address)).toBe(false);
    },
  );
});

describe('trustedProxies', () => {
  it('trusts forwarded addresses only behind a private immediate peer', () => {
    const oneHop = trustedProxies(1);
    expect(oneHop('172.18.0.2', 0)).toBe(true);
    expect(oneHop('198.51.100.7', 0)).toBe(false);
    expect(oneHop('198.51.100.7', 1)).toBe(false);
    const twoHops = trustedProxies(2);
    expect(twoHops('172.18.0.2', 0)).toBe(true);
    expect(twoHops('104.16.0.1', 1)).toBe(true);
    expect(twoHops('203.0.113.9', 2)).toBe(false);
  });
});
