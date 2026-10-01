import { CONSOLE_MODULES, type ConsoleModule, type OrganizationRole } from '@pintell/contracts';

import { PLATFORM_ID, type RelationshipTuple } from './model.js';

const platform = { type: 'platform', id: PLATFORM_ID } as const;

/**
 * Links console modules to the platform, so `platform.administer` opens them.
 * Without these tuples a super-admin sees no screen at all; write them once
 * per tenant (idempotent) and again when a module is added.
 */
export function consoleModulePlatformTuples(
  modules: readonly ConsoleModule[] = CONSOLE_MODULES,
): RelationshipTuple[] {
  return modules.map((module) => ({
    entity: { type: 'console_module', id: module },
    relation: 'platform',
    subject: platform,
  }));
}

/**
 * Platform super-admin (`platform:pintell#super_admin@user`). Granted by the
 * environment bootstrap list or by another super-admin in the console.
 */
export function superAdminTuple(userId: string): RelationshipTuple {
  return { entity: platform, relation: 'super_admin', subject: { type: 'user', id: userId } };
}

/** Grants a console role one module (`console_module#granted@console_role#member`). */
export function consoleModuleGrantTuple(module: ConsoleModule, roleId: string): RelationshipTuple {
  return {
    entity: { type: 'console_module', id: module },
    relation: 'granted',
    subject: { type: 'console_role', id: roleId, relation: 'member' },
  };
}

/** Membership of a user in a vendor organization, mirrored from Clerk. */
export function organizationMemberTuple(
  organizationId: string,
  userId: string,
  role: OrganizationRole,
): RelationshipTuple {
  const entity = { type: 'organization', id: organizationId } as const;
  const subject = { type: 'user', id: userId } as const;
  return role === 'admin'
    ? { entity, relation: 'admin', subject }
    : { entity, relation: 'member', subject };
}

/**
 * An uploaded document: owned by the uploading organization and reachable by
 * platform administrators. Both tuples belong in the same write.
 */
export function uploadedDocumentTuples(
  documentId: string,
  organizationId: string,
): RelationshipTuple[] {
  const entity = { type: 'document', id: documentId } as const;
  return [
    { entity, relation: 'owner', subject: { type: 'organization', id: organizationId } },
    { entity, relation: 'platform', subject: platform },
  ];
}
