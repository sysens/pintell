import {
  type ClerkMembershipSnapshot,
  type ClerkOrganizationSnapshot,
  ClerkDirectory,
  type ClerkUserSnapshot,
} from '../infrastructure/clerk/clerk-directory.js';
import {
  AccountMirror,
  type MirroredOrganization,
  type MirrorState,
} from '../modules/accounts/account-mirror.repository.js';

/** Clerk as a set of maps; an absent entry is an entity Clerk has deleted. */
export class FakeClerkDirectory extends ClerkDirectory {
  readonly users = new Map<string, ClerkUserSnapshot>();
  readonly organizations = new Map<string, ClerkOrganizationSnapshot>();
  readonly memberships = new Map<string, ClerkMembershipSnapshot>();
  readonly renamed: [string, string][] = [];
  readonly removedMemberships: string[] = [];
  calls = 0;

  getUser(userId: string): Promise<ClerkUserSnapshot | null> {
    this.calls += 1;
    return Promise.resolve(this.users.get(userId) ?? null);
  }

  getOrganization(organizationId: string): Promise<ClerkOrganizationSnapshot | null> {
    this.calls += 1;
    return Promise.resolve(this.organizations.get(organizationId) ?? null);
  }

  getMembership(organizationId: string, userId: string): Promise<ClerkMembershipSnapshot | null> {
    this.calls += 1;
    return Promise.resolve(this.memberships.get(`${organizationId}/${userId}`) ?? null);
  }

  renameOrganization(organizationId: string, name: string): Promise<void> {
    this.renamed.push([organizationId, name]);
    return Promise.resolve();
  }

  removeMembership(organizationId: string, userId: string): Promise<void> {
    this.removedMemberships.push(`${organizationId}/${userId}`);
    this.memberships.delete(`${organizationId}/${userId}`);
    return Promise.resolve();
  }
}

interface Row<Value> {
  value: Value;
  deleted: boolean;
}

/** The mirror tables in memory, with the transactional behaviour of the real one. */
export class FakeAccountMirror extends AccountMirror {
  readonly users = new Map<string, Row<ClerkUserSnapshot>>();
  readonly organizations = new Map<string, Row<ClerkOrganizationSnapshot>>();
  readonly members = new Map<string, ClerkMembershipSnapshot>();
  /** Kind and status per organization, as the `organizations` columns hold them. */
  readonly details = new Map<string, MirroredOrganization>();

  userState(userId: string): Promise<MirrorState> {
    return Promise.resolve(stateOf(this.users.get(userId)));
  }

  organizationState(organizationId: string): Promise<MirrorState> {
    return Promise.resolve(stateOf(this.organizations.get(organizationId)));
  }

  organizationDetails(organizationId: string): Promise<MirroredOrganization | null> {
    const row = this.organizations.get(organizationId);
    const details = this.details.get(organizationId);
    return Promise.resolve(row === undefined || row.deleted ? null : (details ?? null));
  }

  membershipExists(organizationId: string, userId: string): Promise<boolean> {
    return Promise.resolve(this.members.has(`${organizationId}/${userId}`));
  }

  upsertUser(user: ClerkUserSnapshot): Promise<void> {
    const row = this.users.get(user.id);
    if (row?.deleted !== true) {
      this.users.set(user.id, { value: user, deleted: false });
    }
    return Promise.resolve();
  }

  markUserDeleted(userId: string): Promise<void> {
    const row = this.users.get(userId);
    if (row !== undefined) {
      this.users.set(userId, { value: { ...row.value, email: null, phone: null }, deleted: true });
    }
    for (const key of [...this.members.keys()].filter((entry) => entry.endsWith(`/${userId}`))) {
      this.members.delete(key);
    }
    return Promise.resolve();
  }

  async upsertOrganization(
    organization: ClerkOrganizationSnapshot,
    onCreated: () => Promise<void>,
  ): Promise<{ readonly created: boolean }> {
    const row = this.organizations.get(organization.id);
    const kind = organization.onboarding?.kind ?? null;
    if (row !== undefined) {
      if (!row.deleted) {
        this.organizations.set(organization.id, { value: organization, deleted: false });
        const current = this.details.get(organization.id);
        // Onboarding fills an empty kind only, like the real coalesce.
        this.details.set(organization.id, {
          kind: current?.kind ?? kind,
          status: current?.status ?? 'pending',
        });
      }
      return { created: false };
    }
    // Committed only if the side effects succeed, like the real transaction.
    await onCreated();
    this.organizations.set(organization.id, { value: organization, deleted: false });
    this.details.set(organization.id, { kind, status: 'pending' });
    return { created: true };
  }

  markOrganizationDeleted(organizationId: string): Promise<void> {
    const row = this.organizations.get(organizationId);
    if (row !== undefined) {
      this.organizations.set(organizationId, { ...row, deleted: true });
    }
    for (const key of [...this.members.keys()].filter((entry) =>
      entry.startsWith(`${organizationId}/`),
    )) {
      this.members.delete(key);
    }
    return Promise.resolve();
  }

  upsertMembership(membership: ClerkMembershipSnapshot): Promise<void> {
    this.members.set(`${membership.organizationId}/${membership.userId}`, membership);
    return Promise.resolve();
  }

  deleteMembership(organizationId: string, userId: string): Promise<void> {
    this.members.delete(`${organizationId}/${userId}`);
    return Promise.resolve();
  }
}

function stateOf<Value>(row: Row<Value> | undefined): MirrorState {
  if (row === undefined) {
    return 'missing';
  }
  return row.deleted ? 'deleted' : 'live';
}
