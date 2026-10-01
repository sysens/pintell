import {
  API_ROUTES,
  auditListResponseSchema,
  bulkOrganizationReviewResponseSchema,
  consoleOrganizationDetailSchema,
  consoleOrganizationListResponseSchema,
  consoleRoleListResponseSchema,
  consoleRoleSchema,
  consoleUserListResponseSchema,
  consoleUserSchema,
  consoleVendorProfileSchema,
  organizationQuestionsResponseSchema,
  quotaPolicySchema,
  type auditListQuerySchema,
  type AuditListResponse,
  type bulkOrganizationReviewBodySchema,
  type BulkOrganizationReviewResponse,
  type ConsoleOrganizationDetail,
  type consoleOrganizationListQuerySchema,
  type ConsoleOrganizationListResponse,
  type ConsoleRole,
  type ConsoleRoleListResponse,
  type ConsoleUser,
  type consoleUserListQuerySchema,
  type ConsoleUserListResponse,
  type ConsoleVendorProfile,
  type createConsoleRoleBodySchema,
  type organizationQuestionsQuerySchema,
  type OrganizationQuestionsResponse,
  type QuotaPolicy,
  type quotaPolicyBodySchema,
  type updateConsoleOrganizationBodySchema,
  type updateConsoleRoleBodySchema,
} from '@pintell/contracts';

import type { CallOptions, Transport } from '../../transport.js';
import type { BodyOf, QueryOf } from '../../types.js';

export type ConsoleOrganizationListParams = QueryOf<typeof consoleOrganizationListQuerySchema>;
export type UpdateConsoleOrganizationInput = BodyOf<typeof updateConsoleOrganizationBodySchema>;
export type BulkOrganizationReviewInput = BodyOf<typeof bulkOrganizationReviewBodySchema>;
export type OrganizationQuestionsParams = QueryOf<typeof organizationQuestionsQuerySchema>;
export type QuotaPolicyInput = BodyOf<typeof quotaPolicyBodySchema>;
export type CreateConsoleRoleInput = BodyOf<typeof createConsoleRoleBodySchema>;
export type UpdateConsoleRoleInput = BodyOf<typeof updateConsoleRoleBodySchema>;
export type ConsoleUserListParams = QueryOf<typeof consoleUserListQuerySchema>;
export type AuditListParams = QueryOf<typeof auditListQuerySchema>;

const routes = API_ROUTES.console;

/** Vendor organizations, quotas, operator access and the audit trail. */
export function consoleGovernanceApi(t: Transport) {
  return {
    organizations: {
      list: (
        query: ConsoleOrganizationListParams = {},
        options?: CallOptions,
      ): Promise<ConsoleOrganizationListResponse> =>
        t.json(
          { method: 'GET', path: routes.organizations.list, query, signal: options?.signal },
          consoleOrganizationListResponseSchema,
        ),
      get: (id: string, options?: CallOptions): Promise<ConsoleOrganizationDetail> =>
        t.json(
          { method: 'GET', path: routes.organizations.detail(id), signal: options?.signal },
          consoleOrganizationDetailSchema,
        ),
      update: (
        id: string,
        body: UpdateConsoleOrganizationInput,
        options?: CallOptions,
      ): Promise<ConsoleOrganizationDetail> =>
        t.json(
          { method: 'PATCH', path: routes.organizations.detail(id), body, signal: options?.signal },
          consoleOrganizationDetailSchema,
        ),
      /** One decision for several organizations; each row reports its own outcome. */
      reviewMany: (
        body: BulkOrganizationReviewInput,
        options?: CallOptions,
      ): Promise<BulkOrganizationReviewResponse> =>
        t.json(
          { method: 'POST', path: routes.organizations.review, body, signal: options?.signal },
          bulkOrganizationReviewResponseSchema,
        ),
      questions: (
        id: string,
        query: OrganizationQuestionsParams = {},
        options?: CallOptions,
      ): Promise<OrganizationQuestionsResponse> =>
        t.json(
          {
            method: 'GET',
            path: routes.organizations.questions(id),
            query,
            signal: options?.signal,
          },
          organizationQuestionsResponseSchema,
        ),
      /** What the organization declares about itself, read-only. */
      profile: (id: string, options?: CallOptions): Promise<ConsoleVendorProfile> =>
        t.json(
          { method: 'GET', path: routes.organizations.profile(id), signal: options?.signal },
          consoleVendorProfileSchema,
        ),
    },
    quotaPolicy: {
      get: (options?: CallOptions): Promise<QuotaPolicy> =>
        t.json(
          { method: 'GET', path: routes.quotaPolicy, signal: options?.signal },
          quotaPolicySchema,
        ),
      update: (body: QuotaPolicyInput, options?: CallOptions): Promise<QuotaPolicy> =>
        t.json(
          { method: 'PUT', path: routes.quotaPolicy, body, signal: options?.signal },
          quotaPolicySchema,
        ),
    },
    roles: {
      list: (options?: CallOptions): Promise<ConsoleRoleListResponse> =>
        t.json(
          { method: 'GET', path: routes.access.roles, signal: options?.signal },
          consoleRoleListResponseSchema,
        ),
      create: (body: CreateConsoleRoleInput, options?: CallOptions): Promise<ConsoleRole> =>
        t.json(
          { method: 'POST', path: routes.access.roles, body, signal: options?.signal },
          consoleRoleSchema,
        ),
      update: (
        id: string,
        body: UpdateConsoleRoleInput,
        options?: CallOptions,
      ): Promise<ConsoleRole> =>
        t.json(
          { method: 'PATCH', path: routes.access.role(id), body, signal: options?.signal },
          consoleRoleSchema,
        ),
      remove: (id: string, options?: CallOptions): Promise<void> =>
        t.empty({ method: 'DELETE', path: routes.access.role(id), signal: options?.signal }),
      addMember: (id: string, userId: string, options?: CallOptions): Promise<ConsoleRole> =>
        t.json(
          {
            method: 'POST',
            path: routes.access.roleMembers(id),
            body: { userId },
            signal: options?.signal,
          },
          consoleRoleSchema,
        ),
      removeMember: (id: string, userId: string, options?: CallOptions): Promise<void> =>
        t.empty({
          method: 'DELETE',
          path: routes.access.roleMember(id, userId),
          signal: options?.signal,
        }),
    },
    users: {
      list: (
        query: ConsoleUserListParams = {},
        options?: CallOptions,
      ): Promise<ConsoleUserListResponse> =>
        t.json(
          { method: 'GET', path: routes.access.users, query, signal: options?.signal },
          consoleUserListResponseSchema,
        ),
      grantSuperAdmin: (userId: string, options?: CallOptions): Promise<ConsoleUser> =>
        t.json(
          { method: 'POST', path: routes.access.superAdmin(userId), signal: options?.signal },
          consoleUserSchema,
        ),
      /** Refused for the caller's own account and for the last super-admin. */
      revokeSuperAdmin: (userId: string, options?: CallOptions): Promise<ConsoleUser> =>
        t.json(
          { method: 'DELETE', path: routes.access.superAdmin(userId), signal: options?.signal },
          consoleUserSchema,
        ),
      /** Bans the account in Clerk and ends its console roles. */
      deactivate: (userId: string, options?: CallOptions): Promise<ConsoleUser> =>
        t.json(
          { method: 'POST', path: routes.access.deactivate(userId), signal: options?.signal },
          consoleUserSchema,
        ),
      reactivate: (userId: string, options?: CallOptions): Promise<ConsoleUser> =>
        t.json(
          { method: 'POST', path: routes.access.reactivate(userId), signal: options?.signal },
          consoleUserSchema,
        ),
    },
    audit: {
      list: (query: AuditListParams = {}, options?: CallOptions): Promise<AuditListResponse> =>
        t.json(
          { method: 'GET', path: routes.audit, query, signal: options?.signal },
          auditListResponseSchema,
        ),
    },
  };
}

export type ConsoleGovernanceApi = ReturnType<typeof consoleGovernanceApi>;
