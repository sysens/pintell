import { Global, Injectable, Module } from '@nestjs/common';
import { type JsonObject, jsonObjectSchema } from '@pintell/contracts';
import type { DatabaseHandle, Executor } from '@pintell/db';
import { auditLog } from '@pintell/db/schema';
import type { FastifyRequest } from 'fastify';
import { z } from 'zod';

import { InjectDatabase } from '../database/database.module.js';

/** Dotted verb: `organization.profile_update`, `console_role.grant`, `sync.trigger`. */
const actionSchema = z
  .string()
  .regex(/^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/)
  .max(100);
const MAX_USER_AGENT = 512;

/** Where a privileged request came from, as recorded next to the action. */
export interface ClientInfo {
  readonly ip: string | null;
  readonly userAgent: string | null;
}

export interface AuditEntry {
  readonly action: string;
  readonly targetType: string;
  readonly targetId: string | null;
  readonly actorUserId: string | null;
  readonly organizationId: string | null;
  /** Facts about the change (ids, changed field names). Never secrets or declared figures. */
  readonly metadata?: JsonObject;
  readonly client?: ClientInfo;
}

/** The proxy-aware client address (trustProxy: 1) and a bounded user agent. */
export function clientInfo(request: FastifyRequest): ClientInfo {
  const userAgent = request.headers['user-agent'];
  return {
    ip: request.ip === '' ? null : request.ip,
    userAgent: userAgent === undefined ? null : userAgent.slice(0, MAX_USER_AGENT),
  };
}

/**
 * Appends to `audit_log`. Pass the transaction that makes the change, so the change
 * and its record commit or roll back together:
 *
 *   await db.transaction(async (tx) => { …; await audit.record({ … }, tx); });
 */
@Injectable()
export class AuditService {
  constructor(@InjectDatabase() private readonly database: DatabaseHandle) {}

  async record(entry: AuditEntry, executor: Executor = this.database.db): Promise<void> {
    await executor.insert(auditLog).values({
      action: actionSchema.parse(entry.action),
      targetType: entry.targetType,
      targetId: entry.targetId,
      actorUserId: entry.actorUserId,
      organizationId: entry.organizationId,
      metadata: jsonObjectSchema.parse(entry.metadata ?? {}),
      ip: entry.client?.ip ?? null,
      userAgent: entry.client?.userAgent ?? null,
    });
  }
}

@Global()
@Module({ providers: [AuditService], exports: [AuditService] })
export class AuditModule {}
