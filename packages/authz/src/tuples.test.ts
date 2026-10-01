import { CONSOLE_MODULES } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

import { toTuples } from './mapping.js';
import { PLATFORM_ID } from './model.js';
import {
  consoleModuleGrantTuple,
  consoleModulePlatformTuples,
  organizationMemberTuple,
  superAdminTuple,
  uploadedDocumentTuples,
} from './tuples.js';

describe('tuple builders', () => {
  it('links every console module to the platform in one write', () => {
    const tuples = consoleModulePlatformTuples();
    expect(tuples).toHaveLength(CONSOLE_MODULES.length);
    expect(tuples[0]).toEqual({
      entity: { type: 'console_module', id: CONSOLE_MODULES[0] },
      relation: 'platform',
      subject: { type: 'platform', id: PLATFORM_ID },
    });
    expect(() => toTuples(tuples)).not.toThrow();
  });

  it('grants a module to the members of a console role', () => {
    expect(toTuples([consoleModuleGrantTuple('queues', 'role_ops')])[0]?.subject).toEqual({
      type: 'console_role',
      id: 'role_ops',
      relation: 'member',
    });
  });

  it('makes a user a platform super-admin', () => {
    const tuple = superAdminTuple('user_1');
    expect(tuple).toEqual({
      entity: { type: 'platform', id: PLATFORM_ID },
      relation: 'super_admin',
      subject: { type: 'user', id: 'user_1' },
    });
    expect(() => toTuples([tuple])).not.toThrow();
  });

  it('mirrors organization roles as relations', () => {
    expect(organizationMemberTuple('org_1', 'user_1', 'admin')).toMatchObject({
      relation: 'admin',
      subject: { type: 'user', id: 'user_1' },
    });
    expect(organizationMemberTuple('org_1', 'user_2', 'member').relation).toBe('member');
  });

  it('makes an upload private to its organization and visible to platform admins', () => {
    expect(uploadedDocumentTuples('doc_1', 'org_1')).toEqual([
      {
        entity: { type: 'document', id: 'doc_1' },
        relation: 'owner',
        subject: { type: 'organization', id: 'org_1' },
      },
      {
        entity: { type: 'document', id: 'doc_1' },
        relation: 'platform',
        subject: { type: 'platform', id: PLATFORM_ID },
      },
    ]);
  });
});
