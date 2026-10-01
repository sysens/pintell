import { Inject, Injectable } from '@nestjs/common';
import type { ErrorCode } from '@pintell/contracts';

import { PermissionsService } from '../../infrastructure/authz/permissions.service.js';
import type { Principal } from '../auth/principal.js';
import { AppError } from '../errors/app-error.js';
import type { AccessRequirement } from './access.decorators.js';
import { OrganizationStatusLookup } from './organization-status.js';

export type PermissionChecker = Pick<PermissionsService, 'check' | 'isPlatformAdmin'>;

/**
 * Evaluates `AccessRequirement`s against Permify. Used by the global
 * `AuthorizationGuard`, and directly by handlers whose rule depends on the resource
 * (`await access.assert(principal, { kind: 'organization', allowUnconfirmed: false })`).
 * Permify outages propagate as `AuthzUnavailableError` (503), never as "allowed".
 */
@Injectable()
export class AccessPolicy {
  constructor(
    @Inject(PermissionsService) private readonly permissions: PermissionChecker,
    private readonly organizations: OrganizationStatusLookup,
  ) {}

  async assert(principal: Principal, requirement: AccessRequirement): Promise<void> {
    const subject = { type: 'user', id: principal.userId } as const;
    switch (requirement.kind) {
      case 'organization': {
        const organizationId = activeOrganization(principal);
        const allowed = await this.permissions.check({
          entity: { type: 'organization', id: organizationId },
          permission: requirement.allowUnconfirmed ? 'view' : 'use_product',
          subject,
        });
        if (!allowed) {
          throw new AppError(
            await this.refusalFor(organizationId, !requirement.allowUnconfirmed),
            403,
          );
        }
        return;
      }
      case 'organization-admin': {
        const organizationId = activeOrganization(principal);
        const allowed = await this.permissions.check({
          entity: { type: 'organization', id: organizationId },
          permission: 'manage',
          subject,
        });
        if (!allowed) {
          throw new AppError(await this.refusalFor(organizationId, false), 403);
        }
        return;
      }
      case 'console-module': {
        const allowed = await this.permissions.check({
          entity: { type: 'console_module', id: requirement.module },
          permission: 'open',
          subject,
        });
        if (!allowed) {
          throw new AppError('module_required', 403);
        }
        return;
      }
      case 'platform-admin': {
        if (!(await this.permissions.isPlatformAdmin(principal.userId))) {
          throw new AppError('platform_admin_required', 403);
        }
        return;
      }
      case 'any-of': {
        let refusal: AppError | null = null;
        for (const option of requirement.options) {
          try {
            await this.assert(principal, option);
            return;
          } catch (error) {
            // Only a refusal moves on to the next option; a Permify outage
            // (AuthzUnavailableError, 503) must never turn into "allowed".
            if (!(error instanceof AppError)) {
              throw error;
            }
            refusal ??= error;
          }
        }
        throw refusal ?? new AppError('permission_denied', 403);
      }
    }
  }

  /**
   * Why the organization check failed. No mirrored row yet means the organization
   * was created seconds ago and its webhook has not landed: to the user that is the
   * waiting room, which is also where a brand-new organization belongs.
   */
  private async refusalFor(organizationId: string, reviewMatters: boolean): Promise<ErrorCode> {
    const state = await this.organizations.find(organizationId);
    if (state === null) {
      return 'organization_pending';
    }
    if (state.deleted) {
      return 'organization_required';
    }
    if (reviewMatters && state.status === 'pending') {
      return 'organization_pending';
    }
    if (reviewMatters && state.status === 'rejected') {
      return 'organization_rejected';
    }
    return 'permission_denied';
  }
}

function activeOrganization(principal: Principal): string {
  if (principal.organizationId === null) {
    throw new AppError('organization_required', 403);
  }
  return principal.organizationId;
}
