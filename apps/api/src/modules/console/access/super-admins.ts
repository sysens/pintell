import { type Authz, PLATFORM_ID } from '@pintell/authz';

/** Lookups page by 100; this bounds the super-admin list at 1,000 people. */
const MAX_LOOKUP_PAGES = 10;

export type SuperAdminLookup = Pick<Authz, 'lookupSubjectIds'>;

/**
 * Everyone holding `platform:pintell#super_admin`, read from Permify — the
 * only place it is recorded. An outage throws (503), never an empty set that
 * would read as "nobody is an administrator".
 */
export async function superAdminIds(authz: SuperAdminLookup): Promise<Set<string>> {
  const ids = new Set<string>();
  let continuousToken: string | undefined;
  for (let page = 0; page < MAX_LOOKUP_PAGES; page += 1) {
    const result = await authz.lookupSubjectIds({
      entity: { type: 'platform', id: PLATFORM_ID },
      permission: 'super_admin',
      subjectType: 'user',
      ...(continuousToken === undefined ? {} : { continuousToken }),
    });
    for (const id of result.ids) {
      ids.add(id);
    }
    if (result.continuousToken === null) {
      break;
    }
    continuousToken = result.continuousToken;
  }
  return ids;
}
