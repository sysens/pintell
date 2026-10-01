import { z } from 'zod';

import { consoleModuleSchema } from '../../enums/platform.js';
import { jsonObjectSchema } from '../../primitives/json.js';
import {
  cursorPageSchema,
  cursorQuerySchema,
  pageQuerySchema,
  pageSchema,
} from '../../primitives/pagination.js';
import {
  hasAnyField,
  httpUrlSchema,
  idSchema,
  isoDateTimeSchema,
  isOrderedInstantRange,
  NO_FIELDS_MESSAGE,
  queryBooleanSchema,
  searchTextSchema,
} from '../common.js';

const countSchema = z.number().int().nonnegative();

const moduleListSchema = z
  .array(consoleModuleSchema)
  .refine((modules) => new Set(modules).size === modules.length, 'Modules must be unique');

/** An operator role: a named set of console modules, granted through Permify. */
export const consoleRoleSchema = z.object({
  id: idSchema,
  name: z.string(),
  description: z.string().nullable(),
  modules: z.array(consoleModuleSchema),
  memberCount: countSchema,
  createdAt: isoDateTimeSchema,
  updatedAt: isoDateTimeSchema,
});
export type ConsoleRole = z.infer<typeof consoleRoleSchema>;

/** `GET /v1/console/access/roles` */
export const consoleRoleListResponseSchema = z.object({ items: z.array(consoleRoleSchema) });
export type ConsoleRoleListResponse = z.infer<typeof consoleRoleListResponseSchema>;

const roleNameSchema = z.string().trim().min(1).max(80);
const roleDescriptionSchema = z.string().trim().min(1).max(500).nullable();

/** `POST /v1/console/access/roles` */
export const createConsoleRoleBodySchema = z.object({
  name: roleNameSchema,
  description: roleDescriptionSchema.default(null),
  modules: moduleListSchema,
});
export type CreateConsoleRoleBody = z.infer<typeof createConsoleRoleBodySchema>;

/**
 * `PATCH /v1/console/access/roles/:id`. The API refuses a change that would
 * leave the caller without the access module (`self_access_locked`).
 */
export const updateConsoleRoleBodySchema = z
  .object({
    name: roleNameSchema.optional(),
    description: roleDescriptionSchema.optional(),
    modules: moduleListSchema.optional(),
  })
  .refine(hasAnyField, NO_FIELDS_MESSAGE);
export type UpdateConsoleRoleBody = z.infer<typeof updateConsoleRoleBodySchema>;

/** `POST /v1/console/access/roles/:id/members` */
export const addRoleMemberBodySchema = z.object({ userId: idSchema });
export type AddRoleMemberBody = z.infer<typeof addRoleMemberBodySchema>;

/** `DELETE /v1/console/access/roles/:id/members/:userId` */
export const roleMemberParamsSchema = z.object({ id: idSchema, userId: idSchema });
export type RoleMemberParams = z.infer<typeof roleMemberParamsSchema>;

/**
 * A person who can open the console, or who could until an operator
 * deactivated them. Only a super-admin grants or revokes super-admin, and
 * never for their own account; the environment bootstrap list seeds the first.
 */
export const consoleUserSchema = z.object({
  id: idSchema,
  email: z.string().max(320).nullable(),
  fullName: z.string().nullable(),
  imageUrl: httpUrlSchema.nullable(),
  isSuperAdmin: z.boolean(),
  roles: z.array(z.object({ id: idSchema, name: z.string() })),
  /** Effective modules: the union of the roles', or every module for a super-admin. */
  modules: z.array(consoleModuleSchema),
  /** Last authenticated request (tracked every few minutes), despite the historical name. */
  lastSignInAt: isoDateTimeSchema.nullable(),
  /** Set while the account is banned in Clerk; it cannot sign in anywhere. */
  deactivatedAt: isoDateTimeSchema.nullable(),
  createdAt: isoDateTimeSchema,
});
export type ConsoleUser = z.infer<typeof consoleUserSchema>;

/**
 * `GET /v1/console/access/users`. By default only people with console access
 * (a role, super-admin) or a deactivation; `everyone` searches every signed-up
 * person instead and then needs `q`, so the whole user table is never listed.
 */
export const consoleUserListQuerySchema = pageQuerySchema
  .extend({
    q: searchTextSchema.optional(),
    roleId: idSchema.optional(),
    superAdminOnly: queryBooleanSchema.optional(),
    deactivatedOnly: queryBooleanSchema.optional(),
    everyone: queryBooleanSchema.optional(),
  })
  .refine((query) => query.everyone !== true || query.q !== undefined, {
    message: 'Searching everyone requires q',
    path: ['q'],
  });
export type ConsoleUserListQuery = z.infer<typeof consoleUserListQuerySchema>;

/**
 * `POST|DELETE /v1/console/access/users/:userId/super-admin`,
 * `POST /v1/console/access/users/:userId/deactivate|reactivate` — all answer
 * the person as they are afterwards. Refused with `self_access_locked` on the
 * caller's own account and with `conflict` for the last super-admin.
 */
export const consoleUserParamsSchema = z.object({ userId: idSchema });
export type ConsoleUserParams = z.infer<typeof consoleUserParamsSchema>;

export const consoleUserListResponseSchema = pageSchema(consoleUserSchema);
export type ConsoleUserListResponse = z.infer<typeof consoleUserListResponseSchema>;

export const AUDIT_ACTOR_KINDS = ['user', 'system', 'webhook'] as const;
export const auditActorKindSchema = z.enum(AUDIT_ACTOR_KINDS);
export type AuditActorKind = z.infer<typeof auditActorKindSchema>;

/** Dotted action name, e.g. `organization.confirm`, `requirement.review`. */
export const auditActionSchema = z
  .string()
  .regex(/^[a-z][a-z_]*(?:\.[a-z][a-z_]*)+$/, 'Expected resource.verb');

/** One recorded change. `changes` holds before/after values of the fields touched. */
export const auditEntrySchema = z.object({
  id: idSchema,
  at: isoDateTimeSchema,
  actor: z.object({
    kind: auditActorKindSchema,
    id: idSchema.nullable(),
    name: z.string().nullable(),
  }),
  action: auditActionSchema,
  resourceType: z.string().min(1).max(64),
  resourceId: z.string().max(128).nullable(),
  organizationId: idSchema.nullable(),
  requestId: z.string().nullable(),
  changes: jsonObjectSchema.nullable(),
});
export type AuditEntry = z.infer<typeof auditEntrySchema>;

/** `GET /v1/console/audit` — newest first. */
export const auditListQuerySchema = cursorQuerySchema
  .extend({
    actorId: idSchema.optional(),
    action: auditActionSchema.optional(),
    resourceType: z.string().min(1).max(64).optional(),
    resourceId: z.string().min(1).max(128).optional(),
    organizationId: idSchema.optional(),
    from: isoDateTimeSchema.optional(),
    to: isoDateTimeSchema.optional(),
  })
  .refine((query) => isOrderedInstantRange(query.from, query.to), {
    message: 'to is before from',
    path: ['to'],
  });
export type AuditListQuery = z.infer<typeof auditListQuerySchema>;

export const auditListResponseSchema = cursorPageSchema(auditEntrySchema);
export type AuditListResponse = z.infer<typeof auditListResponseSchema>;
