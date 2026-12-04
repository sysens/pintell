import { createHash } from 'node:crypto';
import { BlockList, isIP } from 'node:net';

import type { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { normalizeIp, type ThrottlerOptions } from '@nestjs/throttler';
import type { FastifyRequest } from 'fastify';

import { routeMetadata } from '../route-metadata.js';

/**
 * Named budgets. Each route is counted against exactly one of them:
 *
 * - `default`  anonymous callers, per client IP (public tender pages and lists);
 * - `member`   signed-in callers, per user (every authenticated route by default);
 * - `chat`     model answers (chat, TOR letters, the AI similarity check), per user;
 * - `uploads`  upload intents and completions, per user;
 * - `console-actions` operator mutations (triggers, reviews, role changes), per user;
 * - `contact`  the public contact form, per client IP: a person sends one message,
 *   so five in ten minutes is already generous and a flood stops there;
 * - `screening` names screened against the whole debarment lists, per user: a
 *   member checks a partner list now and then, never in a loop.
 *
 * Feature modules choose with `@RateLimit('chat')`; health and webhooks opt out with
 * `@SkipRateLimit()`.
 */
export const RATE_LIMIT_POLICIES = [
  'default',
  'member',
  'chat',
  'uploads',
  'console-actions',
  'contact',
  'screening',
] as const;
export type RateLimitPolicy = (typeof RATE_LIMIT_POLICIES)[number];

const MINUTE_MS = 60_000;

/** Requests per window; exceeding one blocks the tracker for `blockMs`. */
export const RATE_LIMITS: Readonly<
  Record<
    RateLimitPolicy,
    { readonly limit: number; readonly ttlMs: number; readonly blockMs: number }
  >
> = {
  default: { limit: 300, ttlMs: MINUTE_MS, blockMs: MINUTE_MS },
  member: { limit: 600, ttlMs: MINUTE_MS, blockMs: MINUTE_MS },
  chat: { limit: 20, ttlMs: MINUTE_MS, blockMs: MINUTE_MS },
  uploads: { limit: 30, ttlMs: MINUTE_MS, blockMs: MINUTE_MS },
  'console-actions': { limit: 60, ttlMs: MINUTE_MS, blockMs: MINUTE_MS },
  contact: { limit: 5, ttlMs: 10 * MINUTE_MS, blockMs: 10 * MINUTE_MS },
  screening: { limit: 20, ttlMs: MINUTE_MS, blockMs: MINUTE_MS },
};

export function throttlerDefinitions(): ThrottlerOptions[] {
  return RATE_LIMIT_POLICIES.map((name) => ({
    name,
    limit: RATE_LIMITS[name].limit,
    ttl: RATE_LIMITS[name].ttlMs,
    blockDuration: RATE_LIMITS[name].blockMs,
  }));
}

export const RateLimitMetadata = Reflector.createDecorator<RateLimitPolicy | 'skip'>();

/** Counts this route (or controller) against `policy` instead of `default`/`member`. */
export const RateLimit = (policy: RateLimitPolicy): MethodDecorator & ClassDecorator =>
  RateLimitMetadata(policy);

/** Not rate limited: orchestrator probes and signed webhooks. */
export const SkipRateLimit = (): MethodDecorator & ClassDecorator => RateLimitMetadata('skip');

/** The policy a request is counted against, or `skip`. */
export function resolvePolicy(
  reflector: Reflector,
  context: ExecutionContext,
): RateLimitPolicy | 'skip' {
  const declared = routeMetadata(reflector, RateLimitMetadata, context);
  if (declared !== undefined) {
    return declared;
  }
  const request = context.switchToHttp().getRequest<FastifyRequest>();
  return request.principal === null ? 'default' : 'member';
}

/**
 * Who is counted: the user when signed in (so one office behind a NAT is not one
 * bucket), otherwise the client address as resolved through the trusted proxy
 * hop; IPv6 is grouped by /64, the smallest block a client usually controls.
 */
export function rateLimitTracker(request: FastifyRequest): string {
  const { principal } = request;
  return principal === null ? `ip:${normalizeIp(request.ip)}` : `user:${principal.userId}`;
}

/** One bucket per policy and tracker (not per route); the tracker is hashed, not stored. */
export function rateLimitKey(policy: string, tracker: string): string {
  return `${policy}:${createHash('sha256').update(tracker).digest('hex').slice(0, 32)}`;
}

const PRIVATE_NETWORKS = new BlockList();
PRIVATE_NETWORKS.addSubnet('10.0.0.0', 8, 'ipv4');
PRIVATE_NETWORKS.addSubnet('172.16.0.0', 12, 'ipv4');
PRIVATE_NETWORKS.addSubnet('192.168.0.0', 16, 'ipv4');
PRIVATE_NETWORKS.addSubnet('127.0.0.0', 8, 'ipv4');
PRIVATE_NETWORKS.addSubnet('100.64.0.0', 10, 'ipv4');
PRIVATE_NETWORKS.addAddress('::1', 'ipv6');
PRIVATE_NETWORKS.addSubnet('fc00::', 7, 'ipv6');
PRIVATE_NETWORKS.addSubnet('fe80::', 10, 'ipv6');

/** Loopback, RFC 1918, CGNAT, ULA and link-local addresses (IPv4-mapped included). */
export function isPrivateAddress(address: string): boolean {
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(address)?.[1];
  const candidate = mapped ?? address;
  const family = isIP(candidate);
  if (family === 0) {
    return false;
  }
  return PRIVATE_NETWORKS.check(candidate, family === 4 ? 'ipv4' : 'ipv6');
}
