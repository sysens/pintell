import { Inject, Injectable } from '@nestjs/common';
import type {
  ConsoleNoticeDetail,
  ConsoleNoticeListQuery,
  ConsoleNoticeListResponse,
  ConsoleNoticeOptions,
  ResanitizeResult,
} from '@pintell/contracts';
import { sanitizeNoticeHtml } from '@pintell/domain/tenders';

import { notFound } from '../../../common/errors/app-error.js';
import { buildPage } from '../../../common/http/pagination.js';
import { AuditService } from '../../../infrastructure/audit/audit.service.js';
import { CacheService } from '../../../infrastructure/cache/cache.service.js';
import { auditEntry, type ConsoleActor } from '../shared/actor.js';
import { toConsoleNotice, toConsoleNoticeDetail } from './notice-rows.js';
import { NoticesRepository } from './notices.repository.js';

export type NoticeStore = Pick<
  NoticesRepository,
  'transaction' | 'list' | 'detail' | 'options' | 'bodiesForUpdate' | 'saveSanitized'
>;
export type AuditWriter = Pick<AuditService, 'record'>;
export type CacheInvalidator = Pick<CacheService, 'invalidateTags'>;

/** What re-running the sanitiser over a stored raw body yields. */
export function resanitizePlan(stored: { bodyHtml: string | null; bodyRaw: string | null }): {
  readonly after: string | null;
  readonly changed: boolean;
  readonly charsBefore: number;
  readonly charsAfter: number;
} {
  const before = stored.bodyHtml ?? '';
  const sanitized = sanitizeNoticeHtml(stored.bodyRaw);
  return {
    // The worker stores an empty sanitised body as null; so does this.
    after: sanitized === '' ? null : sanitized,
    changed: sanitized !== before,
    charsBefore: before.length,
    charsAfter: sanitized.length,
  };
}

/** Notices view (L-48): list, raw/sanitised bodies, re-sanitise. */
@Injectable()
export class NoticesService {
  constructor(
    @Inject(NoticesRepository) private readonly notices: NoticeStore,
    @Inject(AuditService) private readonly audit: AuditWriter,
    @Inject(CacheService) private readonly cache: CacheInvalidator,
  ) {}

  async list(
    query: ConsoleNoticeListQuery,
    now: Date = new Date(),
  ): Promise<ConsoleNoticeListResponse> {
    const { rows, total } = await this.notices.list(query, now);
    return buildPage(
      rows.map((row) => toConsoleNotice(row, now)),
      query,
      total,
    );
  }

  options(): Promise<ConsoleNoticeOptions> {
    return this.notices.options();
  }

  async detail(id: string, now: Date = new Date()): Promise<ConsoleNoticeDetail> {
    const row = await this.notices.detail(id);
    if (row === null) {
      throw notFound('The notice does not exist.');
    }
    return toConsoleNoticeDetail(row, now);
  }

  /**
   * Re-runs the domain sanitiser over `body_raw` (after an allow-list change)
   * without fetching anything upstream. The row is locked for the read-compare-
   * write; tender caches are invalidated after the commit — on every call, so
   * a retry after a Redis failure still clears what the first attempt changed.
   */
  async resanitize(id: string, actor: ConsoleActor): Promise<ResanitizeResult> {
    const result = await this.notices.transaction(async (tx) => {
      const stored = await this.notices.bodiesForUpdate(id, tx);
      if (stored === null) {
        throw notFound('The notice does not exist.');
      }
      const plan = resanitizePlan(stored);
      if (plan.changed) {
        await this.notices.saveSanitized(id, plan.after, tx);
      }
      await this.audit.record(
        auditEntry(actor, {
          action: 'notice.resanitize',
          targetType: 'notice',
          targetId: id,
          metadata: {
            changed: plan.changed,
            charsBefore: plan.charsBefore,
            charsAfter: plan.charsAfter,
          },
        }),
        tx,
      );
      return {
        noticeId: id,
        changed: plan.changed,
        charsBefore: plan.charsBefore,
        charsAfter: plan.charsAfter,
      };
    });
    await this.cache.invalidateTags(['tenders']);
    return result;
  }
}
