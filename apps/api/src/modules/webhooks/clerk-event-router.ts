import type { ClerkWebhookEvent } from '@pintell/contracts';
import { z } from 'zod';

import { AppError } from '../../common/errors/app-error.js';
import type { AccountSyncService } from '../accounts/account-sync.service.js';

export type AccountSync = Pick<
  AccountSyncService,
  | 'reconcileUser'
  | 'removeUser'
  | 'reconcileOrganization'
  | 'removeOrganization'
  | 'reconcileMembership'
>;

const clerkIdSchema = z.string().regex(/^[A-Za-z0-9_-]{1,64}$/);
const entitySchema = z.object({ id: clerkIdSchema });
const membershipSchema = z.object({
  organization: z.object({ id: clerkIdSchema }),
  public_user_data: z.object({ user_id: clerkIdSchema }),
});

function parse<Output>(schema: z.ZodType<Output>, data: object): Output {
  const result = schema.safeParse(data);
  if (!result.success) {
    throw new AppError('webhook_invalid', 400, undefined, { cause: result.error });
  }
  return result.data;
}

/**
 * Maps a verified Clerk event to the reconcile it triggers. Only ids are taken from
 * the payload; the state itself is read back from Clerk (see AccountSyncService).
 * Event types Pintell does not mirror are acknowledged and ignored.
 */
export async function routeClerkEvent(
  event: ClerkWebhookEvent,
  sync: AccountSync,
): Promise<'handled' | 'ignored'> {
  switch (event.type) {
    case 'user.created':
    case 'user.updated':
      await sync.reconcileUser(parse(entitySchema, event.data).id);
      return 'handled';
    case 'user.deleted':
      await sync.removeUser(parse(entitySchema, event.data).id);
      return 'handled';
    case 'organization.created':
    case 'organization.updated':
      await sync.reconcileOrganization(parse(entitySchema, event.data).id);
      return 'handled';
    case 'organization.deleted':
      await sync.removeOrganization(parse(entitySchema, event.data).id);
      return 'handled';
    case 'organizationMembership.created':
    case 'organizationMembership.updated':
    case 'organizationMembership.deleted': {
      const membership = parse(membershipSchema, event.data);
      await sync.reconcileMembership(
        membership.organization.id,
        membership.public_user_data.user_id,
      );
      return 'handled';
    }
    default:
      return 'ignored';
  }
}
