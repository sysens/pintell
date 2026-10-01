import { Injectable } from '@nestjs/common';
import type { AuditListQuery, JsonObject } from '@pintell/contracts';
import type { DatabaseHandle } from '@pintell/db';
import { auditLog, users } from '@pintell/db/schema';
import { and, desc, eq, gte, lte, type SQL, sql } from 'drizzle-orm';

import { InjectDatabase } from '../../../infrastructure/database/database.module.js';
import type { StreamPosition } from '../shared/cursor.js';

export interface AuditRow {
  readonly id: number;
  readonly createdAt: Date;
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
      // ISO text and a bigint literal: raw parameters bypass the column encoders.
      conditions.push(
        sql`(${auditLog.createdAt}, ${auditLog.id}) < (${after.at.toISOString()}::timestamptz, ${after.id}::bigint)`,
      );
    }
    return this.database.db
      .select({
        id: auditLog.id,
        createdAt: auditLog.createdAt,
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
