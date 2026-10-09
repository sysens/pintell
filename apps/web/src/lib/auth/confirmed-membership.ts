import { ensureError, type Me } from '@pintell/contracts';

import { decideMemberAccess } from './member-access';

/** One of the user's organizations that an operator has confirmed. */
export interface ConfirmedMembership {
  organizationId: string;
  name: string;
}

/**
 * The first of `candidates` (organization ids) the API says is confirmed.
 * Confirmation lives in the API, not in Clerk, so each is read with `GET /v1/me`
 * under a token for that organization; `readMe` must not switch the session's
 * active organization. A read that fails is handed to `onFailure` and counts as
 * not confirmed: the caller then falls back to ending the session, as before.
 */
export async function findConfirmedMembership(
  candidates: readonly string[],
  readMe: (organizationId: string) => Promise<Me>,
  onFailure: (error: Error) => void,
): Promise<ConfirmedMembership | null> {
  for (const organizationId of candidates) {
    let me: Me;
    try {
      me = await readMe(organizationId);
    } catch (caught) {
      onFailure(ensureError(caught));
      continue;
    }
    const access = decideMemberAccess({ signedIn: true, me, error: null });
    // The token names the organization; an answer about another one is not this membership.
    const organization = access.kind === 'member' ? access.me.organization : null;
    if (organization?.id === organizationId) {
      return { organizationId, name: organization.name };
    }
  }
  return null;
}
