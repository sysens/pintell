import { Injectable } from '@nestjs/common';
import { type Authz, organizationMemberTuple, superAdminTuple } from '@pintell/authz';
import type { OrganizationRole } from '@pintell/contracts';

import { InjectAuthz } from '../../infrastructure/authz/authz.tokens.js';
import { PermissionsService } from '../../infrastructure/authz/permissions.service.js';

/**
 * The Permify side of the Clerk mirror. Writes and deletes are idempotent, so a
 * redelivered webhook repeats them harmlessly. After each change this replica's
 * decision cache is cleared so the caller sees the effect at once.
 */
@Injectable()
export class AccountRelationships {
  constructor(
    @InjectAuthz() private readonly authz: Authz,
    private readonly permissions: PermissionsService,
  ) {}

  async grantSuperAdmin(userId: string): Promise<void> {
    await this.authz.writeRelationships([superAdminTuple(userId)]);
    this.permissions.clearDecisions();
  }

  /** Every relationship in which the user is the subject. */
  async revokeUser(userId: string): Promise<void> {
    const subject = { type: 'user', ids: [userId] } as const;
    await Promise.all([
      this.authz.deleteRelationships({ entity: { type: 'organization' }, subject }),
      this.authz.deleteRelationships({ entity: { type: 'platform' }, subject }),
      this.authz.deleteRelationships({ entity: { type: 'console_role' }, subject }),
      this.authz.deleteRelationships({ entity: { type: 'conversation' }, subject }),
      this.authz.deleteRelationships({ entity: { type: 'saved_search' }, subject }),
    ]);
    this.permissions.clearDecisions();
  }

  /** New organizations start unconfirmed; an operator's confirmation flips the attribute. */
  async markUnconfirmed(organizationId: string): Promise<void> {
    await this.authz.writeAttributes([
      {
        entity: { type: 'organization', id: organizationId },
        attribute: 'confirmed',
        value: false,
      },
    ]);
    this.permissions.clearDecisions();
  }

  /** Members, admins and everything the organization owns (documents, profile, searches). */
  async revokeOrganization(organizationId: string): Promise<void> {
    const organization = { type: 'organization', ids: [organizationId] } as const;
    await Promise.all([
      this.authz.deleteRelationships({ entity: { type: 'organization', ids: [organizationId] } }),
      this.authz.deleteRelationships({ entity: { type: 'document' }, subject: organization }),
      this.authz.deleteRelationships({ entity: { type: 'vendor_profile' }, subject: organization }),
      this.authz.deleteRelationships({ entity: { type: 'saved_search' }, subject: organization }),
    ]);
    await this.markUnconfirmed(organizationId);
  }

  /** Exactly one of admin/member: a role change must drop the previous relation. */
  async setMembership(
    organizationId: string,
    userId: string,
    role: OrganizationRole,
  ): Promise<void> {
    await this.authz.writeRelationships([organizationMemberTuple(organizationId, userId, role)]);
    await this.authz.deleteRelationships({
      entity: { type: 'organization', ids: [organizationId] },
      relation: role === 'admin' ? 'member' : 'admin',
      subject: { type: 'user', ids: [userId] },
    });
    this.permissions.clearDecisions();
  }

  async removeMembership(organizationId: string, userId: string): Promise<void> {
    await this.authz.deleteRelationships({
      entity: { type: 'organization', ids: [organizationId] },
      subject: { type: 'user', ids: [userId] },
    });
    this.permissions.clearDecisions();
  }
}
