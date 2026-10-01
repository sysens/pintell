import { Injectable } from '@nestjs/common';
import { httpUrlSchema, type Me } from '@pintell/contracts';

import type { Principal } from '../../common/auth/principal.js';
import { AppError } from '../../common/errors/app-error.js';
import { PermissionsService } from '../../infrastructure/authz/permissions.service.js';
import { TokenQuotaService } from '../../infrastructure/quota/token-quota.service.js';
import { AccountSyncService } from '../accounts/account-sync.service.js';
import { AccountReader, type OrganizationRow } from './account-reader.js';

function imageUrlOf(value: string | null): string | null {
  return value !== null && httpUrlSchema.safeParse(value).success ? value : null;
}

function activeOrganization(
  row: OrganizationRow,
  principal: Principal,
): NonNullable<Me['organization']> {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    status: row.status,
    plan: row.plan,
    // The mirrored membership is authoritative; the session claim covers the
    // seconds before its webhook lands.
    role: row.memberRole ?? principal.organizationRole ?? 'member',
    kind: row.kind,
    createdAt: row.createdAt.toISOString(),
  };
}

/**
 * `GET /v1/me` (L-42, L-43): who the caller is, the state of their active
 * organization (the web app routes pending/rejected organizations to the waiting
 * room from this), their token allowance and the console screens they may open.
 * Read on every boot rather than cached, because an operator can confirm the
 * organization at any moment.
 */
@Injectable()
export class MeService {
  constructor(
    private readonly accounts: AccountSyncService,
    private readonly reader: AccountReader,
    private readonly permissions: PermissionsService,
    private readonly quota: TokenQuotaService,
  ) {}

  async me(principal: Principal): Promise<Me> {
    await this.accounts.ensureSynced(principal);
    const { userId, organizationId } = principal;
    const [user, organization, isSuperAdmin] = await Promise.all([
      this.reader.user(userId),
      organizationId === null ? null : this.reader.organization(organizationId, userId),
      this.permissions.isPlatformAdmin(userId),
    ]);
    if (user === null) {
      // A valid token for a user Clerk has deleted: the session is on its way out.
      throw new AppError('authentication_failed', 401);
    }
    const [quota, consoleModules] = await Promise.all([
      organization === null ? null : this.quota.getQuota(organization.id),
      this.permissions.consoleModules(userId, isSuperAdmin),
    ]);
    return {
      user: {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        imageUrl: imageUrlOf(user.imageUrl),
      },
      organization: organization === null ? null : activeOrganization(organization, principal),
      quota,
      permissions: { consoleModules, isSuperAdmin },
    };
  }
}
