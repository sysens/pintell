import { Injectable } from '@nestjs/common';
import type { AuditListQuery, JsonObject } from '@pintell/contracts';
import { afterCursor, type DatabaseHandle, exactInstant } from '@pintell/db';
import { auditLog, users } from '@pintell/db/schema';
import { and, desc, eq, gte, lte, type SQL } from 'drizzle-orm';

import { InjectDatabase } from '../../../infrastructure/database/database.module.js';
import type { StreamPosition } from '../shared/cursor.js';

export interface AuditRow {
  readonly id: number;
  readonly createdAt: Date;
  /** `createdAt` to the microsecond the database stamped: what the next page's cursor carries. */
  readonly cursorAt: string;
  readonly actorUserId: string | null;
  readonly actorName: string | null;
  readonly action: string;
  readonly targetType: string;
  readonly targetId: string | null;
  readonly organizationId: string | null;
  readonly metadata: JsonObject;
}

/** `audit_log`, newest first (created_at desc, id desc — both indexed orders). */
@Injectable()
export class AuditLogRepository {
  constructor(@InjectDatabase() private readonly database: DatabaseHandle) {}

  async list(
    query: AuditListQuery,
    after: StreamPosition | null,
    limit: number,
  ): Promise<AuditRow[]> {
    const conditions: SQL[] = [];
    if (query.actorId !== undefined) {
      conditions.push(eq(auditLog.actorUserId, query.actorId));
    }
    if (query.action !== undefined) {
      conditions.push(eq(auditLog.action, query.action));
    }
    if (query.resourceType !== undefined) {
      conditions.push(eq(auditLog.targetType, query.resourceType));
    }
    if (query.resourceId !== undefined) {
      conditions.push(eq(auditLog.targetId, query.resourceId));
    }
    if (query.organizationId !== undefined) {
      conditions.push(eq(auditLog.organizationId, query.organizationId));
    }
    if (query.from !== undefined) {
      conditions.push(gte(auditLog.createdAt, new Date(query.from)));
    }
    if (query.to !== undefined) {
      conditions.push(lte(auditLog.createdAt, new Date(query.to)));
    }
    if (after !== null) {
      conditions.push(afterCursor(auditLog.createdAt, auditLog.id, after));
    }
    return this.database.db
      .select({
        id: auditLog.id,
        createdAt: auditLog.createdAt,
        cursorAt: exactInstant(auditLog.createdAt),
        actorUserId: auditLog.actorUserId,
        actorName: users.fullName,
        action: auditLog.action,
        targetType: auditLog.targetType,
        targetId: auditLog.targetId,
        organizationId: auditLog.organizationId,
        metadata: auditLog.metadata,
      })
      .from(auditLog)
      .leftJoin(users, eq(users.id, auditLog.actorUserId))
      .where(and(...conditions))
      .orderBy(desc(auditLog.createdAt), desc(auditLog.id))
      .limit(limit);
  }
}
