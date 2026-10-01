import { isTransientFailure } from '@pintell/ai';
import {
  findCompanyWebsite,
  type SearchProvider,
  type WebsiteLookup,
  WEBSITE_SOURCE,
} from '@pintell/ai/enrichment';
import type { Database } from '@pintell/db';
import { contractAwards, notices } from '@pintell/db/schema';
import type { DocumentFetcher } from '@pintell/documents/fetch';
import type { JobPayload } from '@pintell/jobs';
import { Inject, Injectable } from '@nestjs/common';
import { and, eq, isNotNull, isNull, sql } from 'drizzle-orm';

import type { WorkerSettings } from '../../config/env.js';
import { Clock } from '../../infra/clock.js';
import {
  DATABASE,
  LIVENESS_FETCHER,
  SEARCH_PROVIDER,
  WORKER_SETTINGS,
} from '../../infra/tokens.js';
import type { JobContext, JobResult } from '../../runtime/handler.js';
import { livenessProbe } from './liveness.js';

export interface Winner {
  readonly nameKey: string;
  readonly name: string;
  readonly country: string | null;
  /** The contract, for disambiguation. */
  readonly context: string | null;
}

export abstract class WebsiteStore {
  /** Named winners never checked, one per company, with its latest award as context. */
  abstract unchecked(limit: number): Promise<Winner[]>;
  /** A website already found for the same company on another award. */
  abstract known(
    nameKey: string,
  ): Promise<{ readonly url: string; readonly source: string } | null>;
  /** Records the answer on every unchecked award of the company. */
  abstract record(
    nameKey: string,
    url: string | null,
    source: string | null,
    checkedAt: Date,
  ): Promise<void>;
}

@Injectable()
export class DrizzleWebsiteStore extends WebsiteStore {
  constructor(@Inject(DATABASE) private readonly db: Database) {
    super();
  }

  async unchecked(limit: number): Promise<Winner[]> {
    const rows = await this.db
      .selectDistinctOn([contractAwards.supplierNameKey], {
        nameKey: contractAwards.supplierNameKey,
        name: contractAwards.supplierName,
        country: contractAwards.supplierCountry,
        context: notices.title,
      })
      .from(contractAwards)
      .innerJoin(notices, eq(notices.id, contractAwards.noticeId))
      .where(
        and(
          isNotNull(contractAwards.supplierNameKey),
          eq(contractAwards.isAnonymous, false),
          isNull(contractAwards.supplierWebsiteCheckedAt),
        ),
      )
      .orderBy(contractAwards.supplierNameKey, sql`${contractAwards.awardDate} desc nulls last`)
      .limit(limit);
    return rows.flatMap((row) =>
      row.nameKey === null || row.name === null
        ? []
        : [{ nameKey: row.nameKey, name: row.name, country: row.country, context: row.context }],
    );
  }

  async known(nameKey: string): Promise<{ readonly url: string; readonly source: string } | null> {
    const [row] = await this.db
      .select({ url: contractAwards.supplierWebsite, source: contractAwards.supplierWebsiteSource })
      .from(contractAwards)
      .where(
        and(eq(contractAwards.supplierNameKey, nameKey), isNotNull(contractAwards.supplierWebsite)),
      )
      .limit(1);
    return row?.url === null || row === undefined
      ? null
      : { url: row.url, source: row.source ?? WEBSITE_SOURCE };
  }

  async record(
    nameKey: string,
    url: string | null,
    source: string | null,
    checkedAt: Date,
  ): Promise<void> {
    await this.db
      .update(contractAwards)
      .set({
        supplierWebsite: url,
        supplierWebsiteSource: source,
        supplierWebsiteCheckedAt: checkedAt,
      })
      .where(
        and(
          eq(contractAwards.supplierNameKey, nameKey),
          isNull(contractAwards.supplierWebsiteCheckedAt),
        ),
      );
  }
}

/** What one lookup does to the batch: record an answer, or stop and retry later. */
export type WebsiteStep =
  | { readonly action: 'record'; readonly url: string | null; readonly outcome: string }
  | { readonly action: 'stop'; readonly outcome: string };

/**
 * Pure: a lookup as a step. "Not found" is an answer and is recorded, so the
 * company is not searched again every cycle; a rate limit or an outage stops
 * the batch without marking anyone checked.
 */
export function websiteStep(lookup: WebsiteLookup): WebsiteStep {
  switch (lookup.status) {
    case 'found':
      return { action: 'record', url: lookup.url, outcome: 'found' };
    case 'not_found':
      return { action: 'record', url: null, outcome: lookup.reason };
    case 'skipped':
      if (
        lookup.reason !== 'invalid_name' &&
        lookup.reason !== 'no_provider' &&
        isTransientFailure(lookup.reason)
      ) {
        return { action: 'stop', outcome: lookup.reason };
      }
      return { action: 'record', url: null, outcome: lookup.reason };
  }
}

/**
 * Award winners' official websites (L-15): metered web search, then a
 * liveness check through the SSRF-safe fetcher. Runs only when
 * ENRICHMENT_AI_ENABLED is on and a provider is configured (`auto` means
 * Gemini or nothing — never a silent switch to billed Claude search).
 */
@Injectable()
export class EnrichWebsitesHandler {
  constructor(
    private readonly store: WebsiteStore,
    private readonly clock: Clock,
    @Inject(WORKER_SETTINGS) private readonly settings: WorkerSettings,
    @Inject(SEARCH_PROVIDER) private readonly provider: SearchProvider | null,
    @Inject(LIVENESS_FETCHER) private readonly fetcher: Pick<DocumentFetcher, 'fetch'>,
  ) {}

  async handle(payload: JobPayload<'enrich-websites'>, context: JobContext): Promise<JobResult> {
    if (!this.settings.features.enrichmentAi) {
      return { skipped: 'disabled' };
    }
    if (this.provider === null) {
      return { skipped: 'no_provider' };
    }
    const outcomes: Record<string, number> = {};
    const count = (outcome: string): void => {
      outcomes[outcome] = (outcomes[outcome] ?? 0) + 1;
    };
    const isLive = livenessProbe(this.fetcher, context.signal);
    for (const winner of await this.store.unchecked(payload.limit)) {
      const known = await this.store.known(winner.nameKey);
      if (known !== null) {
        await this.store.record(winner.nameKey, known.url, known.source, this.clock.now());
        count('reused');
        continue;
      }
      const lookup = await findCompanyWebsite(
        this.provider,
        { companyName: winner.name, country: winner.country, context: winner.context },
        { isLive, signal: context.signal },
      );
      const step = websiteStep(lookup);
      count(step.outcome);
      if (step.action === 'stop') {
        context.log.warn(
          { reason: step.outcome },
          'website search unavailable; stopping this batch',
        );
        break;
      }
      await this.store.record(
        winner.nameKey,
        step.url,
        step.url === null ? null : WEBSITE_SOURCE,
        this.clock.now(),
      );
    }
    return { provider: this.provider.name, ...outcomes };
  }
}
