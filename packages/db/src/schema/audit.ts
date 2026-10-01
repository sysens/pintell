import type { JsonObject } from '@pintell/contracts';
import { bigint, index, jsonb, pgTable, text } from 'drizzle-orm/pg-core';

import { createdAt, descending } from './columns.js';

/**
 * Append-only record of privileged actions (organization review, role grants,
 * manual triggers, deletions).
 *
 * Actor, organization and target are plain text with no foreign keys: an audit
 * row must outlive the user, organization or record it describes, and a
 * cascade or SET NULL would erase exactly the evidence it exists to keep.
 */
export const auditLog = pgTable(
  'audit_log',
  {
    id: bigint({ mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
    actorUserId: text(),
    organizationId: text(),
    // Dotted verb: `organization.confirm`, `console_role.grant`, `sync.trigger`.
    action: text().notNull(),
    targetType: text().notNull(),
    targetId: text(),
    metadata: jsonb().$type<JsonObject>().notNull().default({}),
    // Text, not inet: a malformed forwarded address must never fail the write
    // that records the action.
    ip: text(),
    userAgent: text(),
    createdAt: createdAt(),
  },
  (t) => [
    index('audit_log_created_idx').on(descending(t.createdAt)),
    index('audit_log_target_idx').on(t.targetType, t.targetId),
    index('audit_log_actor_idx').on(t.actorUserId, descending(t.createdAt)),
  ],
);
