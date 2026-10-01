import type { Plan } from '@pintell/contracts';
import { sql } from 'drizzle-orm';
import {
  bigint,
  char,
  check,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  smallint,
  text,
  uuid,
} from 'drizzle-orm/pg-core';

import { createdAt, descending, timestamptz, updatedAt } from './columns.js';
import {
  consoleModuleEnum,
  localeEnum,
  organizationKindEnum,
  organizationRoleEnum,
  organizationStatusEnum,
  planEnum,
} from './enums.js';

/**
 * Mirror of a Clerk user, kept in sync by verified Clerk webhooks. Clerk owns
 * credentials and sessions; this row exists so the rest of the schema can refer
 * to a person. Deletion is soft (`deleted_at`) so history keeps its author.
 */
export const users = pgTable(
  'users',
  {
    id: text().primaryKey(),
    email: text(),
    phone: text(),
    fullName: text(),
    imageUrl: text(),
    locale: localeEnum(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    // Last authenticated API request, written at most once per few minutes
    // (see the API's activity tracker), so it is "last seen", not a log.
    lastSeenAt: timestamptz(),
    // Set while an operator has banned the account in Clerk from the console.
    deactivatedAt: timestamptz(),
    // Set when super-admin was revoked in the console: the environment
    // bootstrap list then no longer re-grants it on the next Clerk sync.
    superAdminRevokedAt: timestamptz(),
    deletedAt: timestamptz(),
  },
  (t) => [index('users_email_lower_idx').on(sql`lower(${t.email})`)],
);

/**
 * A vendor company: a Clerk organization. Product access requires an operator
 * to confirm it; rejection is a state, never a deletion, so the same company
 * cannot re-register an hour later and arrive in the queue as new.
 */
export const organizations = pgTable(
  'organizations',
  {
    id: text().primaryKey(),
    name: text().notNull(),
    slug: text(),
    kind: organizationKindEnum(),
    country: text(),
    status: organizationStatusEnum().notNull().default('pending'),
    plan: planEnum().notNull().default('trial'),
    // Null inherits the plan limit from quota_policy. An explicit value, zero
    // included, is a deliberate per-organization decision.
    tokenLimitOverride: integer(),
    // Who confirmed or rejected, and when: "why does this company have access"
    // is asked months later.
    reviewedByUserId: text().references(() => users.id, { onDelete: 'set null' }),
    reviewedAt: timestamptz(),
    reviewNote: text(),
    // When the organization agreed to its declared data being stored. Consent
    // that was never timestamped cannot be evidenced later.
    consentedAt: timestamptz(),
    // Last authenticated request made with this organization active; throttled
    // like `users.last_seen_at`, and per organization because a person can
    // belong to several.
    lastActiveAt: timestamptz(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    deletedAt: timestamptz(),
  },
  (t) => [
    // The console's default screen: pending organizations, newest first.
    index('organizations_status_created_idx').on(t.status, descending(t.createdAt)),
    // Not unique here: Clerk owns slug uniqueness, and webhooks can arrive out of
    // order (a rename and a reuse of the old slug), which a unique index in the
    // mirror would turn into a permanently failing delivery.
    index('organizations_slug_idx')
      .on(t.slug)
      .where(sql`${t.slug} is not null`),
    check(
      'organizations_token_limit_non_negative',
      sql`${t.tokenLimitOverride} is null or ${t.tokenLimitOverride} >= 0`,
    ),
  ],
);

export const organizationMembers = pgTable(
  'organization_members',
  {
    organizationId: text()
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    userId: text()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    role: organizationRoleEnum().notNull().default('member'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    primaryKey({ columns: [t.organizationId, t.userId] }),
    index('organization_members_user_idx').on(t.userId),
  ],
);

/**
 * The single editable row that sets monthly token allowances. The database is
 * the authority after the first seed, so a limit changed in the console is
 * never reverted by a deploy.
 *
 * Effective limit = organizations.token_limit_override
 *   ?? plan_limits[organizations.plan] ?? default_monthly_tokens.
 */
export const quotaPolicy = pgTable(
  'quota_policy',
  {
    id: smallint().primaryKey().default(1),
    defaultMonthlyTokens: integer().notNull().default(500_000),
    planLimits: jsonb().$type<Partial<Record<Plan, number>>>().notNull().default({}),
    updatedAt: updatedAt(),
    updatedByUserId: text().references(() => users.id, { onDelete: 'set null' }),
  },
  (t) => [
    check('quota_policy_singleton', sql`${t.id} = 1`),
    check('quota_policy_default_non_negative', sql`${t.defaultMonthlyTokens} >= 0`),
  ],
);

/**
 * One organization's token spend in one calendar month (`YYYY-MM`, UTC).
 *
 * Budgets are enforced with reserve/settle: a request reserves its worst case
 * in a single conditional UPDATE (`used + reserved + n <= limit`), and settles
 * the real figure afterwards, so concurrent requests cannot overshoot. Each
 * hold is itemised in `token_reservations`. See `reserveTokens` / `settleTokens`.
 */
export const tokenUsage = pgTable(
  'token_usage',
  {
    organizationId: text()
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    period: char({ length: 7 }).notNull(),
    usedTokens: bigint({ mode: 'number' }).notNull().default(0),
    reservedTokens: bigint({ mode: 'number' }).notNull().default(0),
    // The settled total split by direction: a long thread is mostly input, a
    // long answer mostly output, and an operator judging a limit needs to see
    // which.
    inputTokens: bigint({ mode: 'number' }).notNull().default(0),
    outputTokens: bigint({ mode: 'number' }).notNull().default(0),
    // Answered requests, not attempts: one refused for want of quota never
    // reaches the model and is not counted.
    requests: integer().notNull().default(0),
    updatedAt: updatedAt(),
  },
  (t) => [
    primaryKey({ columns: [t.organizationId, t.period] }),
    check('token_usage_period_format', sql`${t.period} ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'`),
    check(
      'token_usage_non_negative',
      sql`${t.usedTokens} >= 0 and ${t.reservedTokens} >= 0 and ${t.requests} >= 0`,
    ),
  ],
);

/**
 * One live hold on an organization's allowance: the tokens a request reserved
 * and has not yet settled or released. `token_usage.reserved_tokens` is the
 * sum of these rows, maintained in the same statements that insert and delete
 * them, so a hold orphaned by a crashed process can be reclaimed exactly by
 * its age — whatever other requests the organization keeps making.
 */
export const tokenReservations = pgTable(
  'token_reservations',
  {
    id: uuid().primaryKey().defaultRandom(),
    organizationId: text()
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    period: char({ length: 7 }).notNull(),
    tokens: bigint({ mode: 'number' }).notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    // The sweep of orphaned holds, oldest first.
    index('token_reservations_created_idx').on(t.createdAt),
    // Settle and release find their hold per organization and period; also
    // serves the organization's ON DELETE CASCADE.
    index('token_reservations_usage_idx').on(t.organizationId, t.period),
    check('token_reservations_period_format', sql`${t.period} ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'`),
    check('token_reservations_tokens_positive', sql`${t.tokens} > 0`),
  ],
);

/** A runtime operator role: a named set of console modules (authorised in Permify). */
export const consoleRoles = pgTable('console_roles', {
  id: uuid().primaryKey().defaultRandom(),
  name: text().notNull().unique('console_roles_name_key'),
  description: text(),
  modules: consoleModuleEnum()
    .array()
    .notNull()
    .default(sql`'{}'::console_module[]`),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const consoleRoleMembers = pgTable(
  'console_role_members',
  {
    roleId: uuid()
      .notNull()
      .references(() => consoleRoles.id, { onDelete: 'cascade' }),
    userId: text()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    createdAt: createdAt(),
  },
  (t) => [
    primaryKey({ columns: [t.roleId, t.userId] }),
    index('console_role_members_user_idx').on(t.userId),
  ],
);
