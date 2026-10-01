import type { Principal } from '../../common/auth/principal.js';
import { AppError } from '../../common/errors/app-error.js';

/**
 * The session's active organization. The guards have already required one on
 * every member route; this narrows the type. No organization id is ever taken
 * from the client (legacy Q8).
 */
export function organizationOf(principal: Principal): string {
  if (principal.organizationId === null) {
    throw new AppError('organization_required', 403);
  }
  return principal.organizationId;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;

/**
 * Whether an id from a URL can be a row id. Contract ids are opaque strings;
 * the tables key by UUID, and a non-UUID must be "not found", never a
 * PostgreSQL cast error surfacing as a 500.
 */
export function isUuid(value: string): boolean {
  return UUID.test(value);
}
