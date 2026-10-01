import { Injectable } from '@nestjs/common';
import {
  type AuditEntry,
  auditEntrySchema,
  type AuditListQuery,
  type AuditListResponse,
  type JsonObject,
} from '@pintell/contracts';
import { InjectPinoLogger } from 'nestjs-pino';

import type { LogSink } from '../../../common/logging/log-sink.js';
import { cursorPage, decodeCursor } from '../shared/cursor.js';
import { invalidField } from '../shared/errors.js';
import { AuditLogRepository, type AuditRow } from './audit-log.repository.js';

const MAX_RESOURCE_TYPE = 64;
const MAX_RESOURCE_ID = 128;

/**
 * One row in the contract's shape, or null when the stored row cannot be shown
 * as the contract requires (an action name another writer spelled with digits).
 * The request id travels in the metadata (see `auditEntry`), so it is lifted
 * out and the rest is the change record.
 */
export function toAuditEntry(row: AuditRow): AuditEntry | null {
  const { requestId, ...changes }: JsonObject = row.metadata;
  const candidate = {
    id: String(row.id),
    at: row.createdAt.toISOString(),
    actor: {
      kind: row.actorUserId === null ? 'system' : 'user',
      id: row.actorUserId,
      name: row.actorName,
    },
    action: row.action,
    resourceType: row.targetType.slice(0, MAX_RESOURCE_TYPE),
    resourceId: row.targetId === null ? null : row.targetId.slice(0, MAX_RESOURCE_ID),
    organizationId: row.organizationId,
    requestId: typeof requestId === 'string' ? requestId : null,
    changes: Object.keys(changes).length === 0 ? null : changes,
  };
  const parsed = auditEntrySchema.safeParse(candidate);
  return parsed.success ? parsed.data : null;
}

/** `GET /v1/console/audit`: the append-only log, newest first, keyset-paged. */
@Injectable()
export class AuditLogService {
  constructor(
    private readonly repository: AuditLogRepository,
    @InjectPinoLogger(AuditLogService.name) private readonly logger: LogSink,
  ) {}

  async list(query: AuditListQuery): Promise<AuditListResponse> {
    const after = decodeCursor(query.cursor);
    if (after !== null && !/^\d{1,19}$/.test(after.id)) {
      throw invalidField('cursor', 'invalid_format', 'The cursor is not valid for this list.');
    }
    const rows = await this.repository.list(query, after, query.limit + 1);
    const page = cursorPage(
      rows,
      query.limit,
      (row) => ({ at: row.createdAt, id: String(row.id) }),
      (row) => ({ row, entry: toAuditEntry(row) }),
    );
    const items: AuditEntry[] = [];
    for (const { row, entry } of page.items) {
      if (entry === null) {
        // Shown nowhere else, so it is logged rather than dropped unseen.
        this.logger.warn(
          { auditId: row.id, action: row.action },
          'audit row does not fit the console contract; left out of the list',
        );
      } else {
        items.push(entry);
      }
    }
    return { items, nextCursor: page.nextCursor };
  }
}
