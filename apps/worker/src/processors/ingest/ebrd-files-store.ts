import type { Database } from '@pintell/db';
import { documents, isOpenOpportunity, noticeDocuments, notices } from '@pintell/db/schema';
import { Inject, Injectable } from '@nestjs/common';
import { and, asc, eq, inArray, sql } from 'drizzle-orm';
import type { Redis } from 'ioredis';

import { DATABASE, REDIS_CACHE } from '../../infra/tokens.js';
import { archiveSourceKey } from './captured-archive.js';

/** An open EBRD notice, with the ECEPP ID its stored notice page states. */
export interface EbrdOpenNotice {
  readonly id: string;
  /** From the feed's copy of the notice page (`raw_payload.detail.eceppId`); null when absent. */
  readonly eceppId: string | null;
}

/**
 * The rows `capture-ebrd-files` reads and writes besides the captured files
 * themselves, kept apart so the job is tested without a database.
 */
export abstract class EbrdFilesStore {
  /** Open EBRD notices, soonest deadline first. */
  abstract openNotices(now: Date): Promise<EbrdOpenNotice[]>;
  /**
   * Source key → version of every captured file under the prefix, linked to a
   * notice or not; an archive is held through its members, under its own key.
   */
  abstract heldVersions(prefix: string): Promise<ReadonlyMap<string, string | null>>;
  /** Document id → source key of the captures under the prefix linked to the notice. */
  abstract linkedCaptures(noticeId: string, prefix: string): Promise<ReadonlyMap<string, string>>;
  abstract unlink(noticeId: string, documentIds: readonly string[]): Promise<void>;
}

/** `starts_with` rather than LIKE: a notice id may hold `_`, which LIKE reads as a wildcard. */
const keyStartsWith = (prefix: string) => sql`starts_with(${documents.sourceKey}, ${prefix})`;

@Injectable()
export class DrizzleEbrdFilesStore extends EbrdFilesStore {
  constructor(@Inject(DATABASE) private readonly db: Database) {
    super();
  }

  async openNotices(now: Date): Promise<EbrdOpenNotice[]> {
    const rows = await this.db
      .select({
        id: notices.id,
        eceppId: sql<string | null>`${notices.rawPayload} -> 'detail' ->> 'eceppId'`,
      })
      .from(notices)
      .where(and(eq(notices.source, 'ebrd'), isOpenOpportunity(now)))
      .orderBy(asc(notices.deadlineAt), asc(notices.id));
    return rows.map((row) => ({ id: row.id, eceppId: blankToNull(row.eceppId) }));
  }

  async heldVersions(prefix: string): Promise<ReadonlyMap<string, string | null>> {
    const rows = await this.db
      .select({ sourceKey: documents.sourceKey, version: documents.sourceVersion })
      .from(documents)
      .where(and(eq(documents.origin, 'captured'), keyStartsWith(prefix)));
    const versions = new Map<string, string | null>();
    for (const { sourceKey, version } of rows) {
      if (sourceKey === null) continue;
      versions.set(sourceKey, version);
      const archive = archiveSourceKey(sourceKey);
      if (!versions.has(archive)) versions.set(archive, version);
    }
    return versions;
  }

  async linkedCaptures(noticeId: string, prefix: string): Promise<ReadonlyMap<string, string>> {
    const rows = await this.db
      .select({ id: documents.id, sourceKey: documents.sourceKey })
      .from(noticeDocuments)
      .innerJoin(documents, eq(documents.id, noticeDocuments.documentId))
      .where(and(eq(noticeDocuments.noticeId, noticeId), keyStartsWith(prefix)));
    return new Map(
      rows.flatMap((row) => (row.sourceKey === null ? [] : [[row.id, row.sourceKey] as const])),
    );
  }

  async unlink(noticeId: string, documentIds: readonly string[]): Promise<void> {
    if (documentIds.length === 0) return;
    await this.db
      .delete(noticeDocuments)
      .where(
        and(
          eq(noticeDocuments.noticeId, noticeId),
          inArray(noticeDocuments.documentId, [...documentIds]),
        ),
      );
  }
}

function blankToNull(value: string | null): string | null {
  const trimmed = value?.trim() ?? '';
  return trimmed === '' ? null : trimmed;
}

/**
 * When each notice's exercise was last read. A lost entry only means one more
 * read of that exercise, so it lives in the cache Redis, like the AIIB ETag.
 */
export abstract class EbrdFileChecks {
  abstract read(): Promise<ReadonlyMap<string, Date>>;
  abstract record(noticeId: string, at: Date): Promise<void>;
  abstract forget(noticeIds: readonly string[]): Promise<void>;
}

const CHECKS_KEY = 'pintell:source:ebrd:exercise-checks:v1';

@Injectable()
export class RedisEbrdFileChecks extends EbrdFileChecks {
  constructor(@Inject(REDIS_CACHE) private readonly redis: Redis) {
    super();
  }

  async read(): Promise<ReadonlyMap<string, Date>> {
    const entries = await this.redis.hgetall(CHECKS_KEY);
    const checks = new Map<string, Date>();
    for (const [noticeId, value] of Object.entries(entries)) {
      const at = new Date(value);
      if (!Number.isNaN(at.getTime())) checks.set(noticeId, at);
    }
    return checks;
  }

  async record(noticeId: string, at: Date): Promise<void> {
    await this.redis.hset(CHECKS_KEY, noticeId, at.toISOString());
  }

  async forget(noticeIds: readonly string[]): Promise<void> {
    if (noticeIds.length === 0) return;
    await this.redis.hdel(CHECKS_KEY, ...noticeIds);
  }
}
