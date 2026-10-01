import { AWARD_PARSER_VERSION, isUsefulAward, parseAwardText } from '@pintell/domain/tenders';
import type { JobPayload } from '@pintell/jobs';
import { Injectable } from '@nestjs/common';

import { CacheTags } from '../../infra/cache-tags.js';
import { Clock } from '../../infra/clock.js';
import type { JobContext, JobResult } from '../../runtime/handler.js';
import { awardRows } from './award-rows.js';
import { AwardStore } from './award-store.js';

/**
 * The parser version below which stored parses are redone. An operator run can
 * name an older cut-off; nothing may ask for a version the parser does not
 * produce, which would re-parse the whole archive every cycle.
 */
export function reparseBelow(requested: number | undefined): number {
  return Math.min(requested ?? AWARD_PARSER_VERSION, AWARD_PARSER_VERSION);
}

/**
 * Structured competitor data from Contract Award notices (L-14). Re-parsing
 * is free — it reads text already stored — so every award parsed by an older
 * parser version is redone: without that, a fix reaches only notices arriving
 * after it (legacy D36: evaluated bidders went from 4 to 5 121 on the first
 * re-parse).
 */
@Injectable()
export class ParseAwardsHandler {
  constructor(
    private readonly store: AwardStore,
    private readonly cache: CacheTags,
    private readonly clock: Clock,
  ) {}

  async handle(payload: JobPayload<'parse-awards'>, context: JobContext): Promise<JobResult> {
    const below = reparseBelow(payload.reparseOlderThanVersion);
    const pending = await this.store.pending(payload.limit, below);
    let useful = 0;
    let bidders = 0;
    let anonymous = 0;
    for (const notice of pending) {
      context.signal.throwIfAborted();
      const details = parseAwardText(notice.body);
      const rows = awardRows(details, notice.noticeDate, this.clock.now());
      await this.store.save(notice.id, rows);
      useful += isUsefulAward(details) ? 1 : 0;
      bidders += rows.bidders.length;
      anonymous += rows.award.isAnonymous === true ? 1 : 0;
    }
    let stamped = 0;
    if (pending.length > 0) {
      await this.cache.bump('tenders');
      // A winner parsed (or lost) changes which indexed chunks the
      // similar-awards search may match, without changing their text.
      stamped = await this.store.stampAwardFlags(pending.map((notice) => notice.id));
    }
    return {
      parsed: pending.length,
      useful,
      withoutDetails: pending.length - useful,
      bidders,
      anonymousWinners: anonymous,
      parserVersion: AWARD_PARSER_VERSION,
      chunksStamped: stamped,
    };
  }
}
