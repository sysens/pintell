import {
  type CountryCorrection,
  planUpserts,
  type SectorCorrection,
  type SourceNotice,
  type UpsertPlan,
} from '@pintell/sources';
import type { WrittenNotice } from '@pintell/domain/tenders';
import { Injectable } from '@nestjs/common';

import { Clock } from '../../infra/clock.js';
import { mapNoticeRow, type NoticeInsert } from './notice-row.js';
import { NoticeStore } from './notice-store.js';

/** The facts follow-up planning needs about a written notice. */
export type { WrittenNotice };

export interface NoticeWriteResult {
  readonly plan: UpsertPlan;
  readonly created: readonly WrittenNotice[];
  readonly updated: readonly WrittenNotice[];
}

export interface NoticeWriteOptions {
  /** A listing source (ADB, EBRD) whose detail pages were read now. */
  readonly listingRead: boolean;
  readonly corrections?: readonly CountryCorrection[];
  readonly sectorCorrections?: readonly SectorCorrection[];
}

/** Stands in for a stored row that has no hash yet, so it plans as an update, never a create. */
const UNHASHED = '';

function written(row: NoticeInsert): WrittenNotice {
  return {
    id: row.id,
    noticeType: row.noticeType ?? null,
    deadlineAt: row.deadlineAt ?? null,
    noticeStatus: row.noticeStatus ?? null,
    publishedOn: row.noticeDate ?? null,
    countries: row.countries ?? [],
    hasBody: row.bodyHtml !== null && row.bodyHtml !== undefined,
  };
}

/**
 * Maps a page of `SourceNotice`s to rows and writes them in one transaction.
 *
 * Idempotent by content hash (`planUpserts`): a re-run over unchanged data
 * writes nothing but, for listing sources, the read time — recorded on every
 * notice whose detail was read, unchanged content included, or a stale
 * refresh would repeat on every run.
 */
@Injectable()
export class NoticeWriter {
  constructor(
    private readonly store: NoticeStore,
    private readonly clock: Clock,
  ) {}

  async write(
    notices: readonly SourceNotice[],
    options: NoticeWriteOptions,
  ): Promise<NoticeWriteResult> {
    const corrections = options.corrections ?? [];
    const sectorCorrections = options.sectorCorrections ?? [];
    const empty = { plan: { create: [], update: [], unchangedIds: [] }, created: [], updated: [] };
    if (notices.length === 0 && corrections.length === 0 && sectorCorrections.length === 0) {
      return empty;
    }
    const stored = await this.store.storedState([...new Set(notices.map((notice) => notice.id))]);
    const hashes = new Map<string, string>();
    for (const [id, state] of stored) {
      hashes.set(id, state.contentHash ?? UNHASHED);
    }
    const plan = planUpserts(notices, hashes);
    const now = this.clock.now();
    const map = (notice: SourceNotice) =>
      mapNoticeRow(notice, {
        now,
        stored: stored.get(notice.id) ?? null,
        listingRead: options.listingRead,
      });
    const creates = plan.create.map((notice) => map(notice).insert);
    const updates = plan.update.map((notice) => ({ id: notice.id, row: map(notice) }));
    const byId = new Map(notices.map((notice) => [notice.id, notice]));
    const reads = options.listingRead
      ? plan.unchangedIds.map((id) => ({ id, listingHash: byId.get(id)?.listingHash ?? null }))
      : [];

    const { inserted } = await this.store.write({
      inserts: creates,
      updates: updates.map((update) => ({ id: update.id, set: update.row.update })),
      reads,
      readAt: now,
      corrections,
      sectorCorrections,
    });
    const insertedIds = new Set(inserted);
    return {
      plan,
      created: creates.filter((row) => insertedIds.has(row.id)).map(written),
      updated: updates.map((update) => written(update.row.insert)),
    };
  }
}
