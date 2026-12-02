import type { Database } from '@pintell/db';
import { awardBidders, companyAliases } from '@pintell/db/schema';
import { type FirmAlias, type FirmAppearance, mergeFirms } from '@pintell/domain/tenders';
import type { JobPayload } from '@pintell/jobs';
import { Inject, Injectable } from '@nestjs/common';
import { sql } from 'drizzle-orm';

import { CacheTags } from '../../infra/cache-tags.js';
import { Clock } from '../../infra/clock.js';
import { DATABASE } from '../../infra/tokens.js';
import type { JobContext, JobResult } from '../../runtime/handler.js';

/** Rows per insert: 1,200 aliases at most today, three columns each. */
const INSERT_CHUNK = 1_000;

export abstract class FirmStore {
  /** Every spelling, with its country, as the stored bidders print it. */
  abstract appearances(): Promise<FirmAppearance[]>;
  abstract aliases(): Promise<FirmAlias[]>;
  /** Replaces the whole table in one transaction: readers see the old firms or the new. */
  abstract replace(aliases: readonly FirmAlias[], computedAt: Date): Promise<void>;
}

@Injectable()
export class DrizzleFirmStore extends FirmStore {
  constructor(@Inject(DATABASE) private readonly db: Database) {
    super();
  }

  appearances(): Promise<FirmAppearance[]> {
    return this.db
      .select({
        nameKey: awardBidders.nameKey,
        name: awardBidders.name,
        country: awardBidders.country,
        rows: sql<number>`count(*)::int`,
      })
      .from(awardBidders)
      .groupBy(awardBidders.nameKey, awardBidders.name, awardBidders.country);
  }

  aliases(): Promise<FirmAlias[]> {
    return this.db
      .select({ nameKey: companyAliases.nameKey, firmKey: companyAliases.firmKey })
      .from(companyAliases);
  }

  async replace(aliases: readonly FirmAlias[], computedAt: Date): Promise<void> {
    await this.db.transaction(async (tx) => {
      await tx.delete(companyAliases);
      for (let start = 0; start < aliases.length; start += INSERT_CHUNK) {
        await tx
          .insert(companyAliases)
          .values(
            aliases.slice(start, start + INSERT_CHUNK).map((alias) => ({ ...alias, computedAt })),
          );
      }
    });
  }
}

function sameAliases(left: readonly FirmAlias[], right: readonly FirmAlias[]): boolean {
  const stored = new Map(left.map((alias) => [alias.nameKey, alias.firmKey]));
  return (
    left.length === right.length &&
    right.every((alias) => stored.get(alias.nameKey) === alias.firmKey)
  );
}

/**
 * Rebuilds `company_aliases` (docs/ARCHITECTURE.md, "One firm, many
 * spellings"): every stored spelling through `mergeFirms`, the result
 * written whole. Unchanged firms write nothing; changed ones retire the API's
 * company pages (the `tenders` tag), which group by the table.
 */
@Injectable()
export class MergeCompaniesHandler {
  constructor(
    private readonly store: FirmStore,
    private readonly clock: Clock,
    private readonly cache: CacheTags,
  ) {}

  async handle(_payload: JobPayload<'merge-companies'>, context: JobContext): Promise<JobResult> {
    const [appearances, stored] = await Promise.all([
      this.store.appearances(),
      this.store.aliases(),
    ]);
    const aliases = mergeFirms(appearances);
    const firms = new Set(aliases.map((alias) => alias.firmKey)).size;
    const changed = !sameAliases(stored, aliases);
    if (changed) {
      await this.store.replace(aliases, this.clock.now());
      await this.cache.bump('tenders');
      context.log.info(
        { aliases: aliases.length, firms, before: stored.length },
        'company firms rebuilt',
      );
    }
    return { spellings: appearances.length, aliases: aliases.length, firms, changed };
  }
}
