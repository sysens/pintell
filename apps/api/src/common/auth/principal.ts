import type { OrganizationRole } from '@pintell/contracts';
import { z } from 'zod';

/**
 * Who is calling, as proven by a verified Clerk session token. The organization is
 * the session's *active* organization; authorization of what the principal may do
 * with it is Permify's job, never the token's.
 */
export interface Principal {
  readonly userId: string;
  readonly sessionId: string;
  readonly organizationId: string | null;
  readonly organizationRole: OrganizationRole | null;
}

const clerkIdSchema = z.string().regex(/^[A-Za-z0-9_-]{1,64}$/);

/**
 * The claims we read from a Clerk session token. Version 2 tokens carry the
 * active organization in `o` (`rol` without the `org:` prefix); version 1 tokens
 * in `org_id` / `org_role` (with the prefix). Both are accepted so a Clerk
 * instance can switch versions without an API release.
 */
const sessionClaimsSchema = z.object({
  sub: clerkIdSchema,
  sid: clerkIdSchema,
  /** `active`, or `pending` while the user still owes a session task (e.g. choosing an organization). */
  sts: z.string().optional(),
  o: z
    .object({
      id: clerkIdSchema,
      rol: z.string().max(64).optional(),
    })
    .optional(),
  org_id: clerkIdSchema.optional(),
  org_role: z.string().max(64).optional(),
});

export type SessionClaimsResult =
  | { readonly status: 'active'; readonly principal: Principal }
  | { readonly status: 'pending' }
  | { readonly status: 'malformed' };

/** Clerk's built-in admin role; custom roles are members as far as Pintell is concerned. */
export function organizationRoleFromClerk(role: string | undefined): OrganizationRole {
  return role === 'admin' || role === 'org:admin' ? 'admin' : 'member';
}

/**
 * Reads the principal out of an already verified token payload. A pending session
 * is treated as signed out, which is Clerk's own default (`treatPendingAsSignedOut`).
 */
export function principalFromClaims(payload: object): SessionClaimsResult {
  const parsed = sessionClaimsSchema.safeParse(payload);
  if (!parsed.success) {
    return { status: 'malformed' };
  }
  const claims = parsed.data;
  if (claims.sts !== undefined && claims.sts !== 'active') {
    return { status: 'pending' };
  }
  const organizationId = claims.o?.id ?? claims.org_id ?? null;
  const rawRole = claims.o === undefined ? claims.org_role : claims.o.rol;
  return {
    status: 'active',
    principal: {
      userId: claims.sub,
      sessionId: claims.sid,
      organizationId,
      organizationRole: organizationId === null ? null : organizationRoleFromClerk(rawRole),
    },
  };
}
