import {
  documentRefusal,
  type ExtractionAnswer,
  keyCatalogue,
  type RequirementExtractor,
} from '@pintell/ai/extraction';
import {
  ensureError,
  type ErrorCode,
  type GroupWeights,
  positionProfileOf,
  type ScanCheck,
  type StoredSearchPosition,
} from '@pintell/contracts';
import { dataSheetGroupWeights } from '@pintell/domain/matching';
import { canonicalLines } from '@pintell/domain/text';
import type { JobPayload } from '@pintell/jobs';
import { Inject, Injectable } from '@nestjs/common';
import { UnrecoverableError } from 'bullmq';

import { Clock } from '../../infra/clock.js';
import { ErrorReporter } from '../../infra/error-reporter.js';
import type { JobContext, JobResult } from '../../runtime/handler.js';
import {
  type EarlierReading,
  ExpertSearchStore,
  type PendingSearch,
} from './expert-search-store.js';
import { REQUIREMENT_EXTRACTOR } from './extract-config.js';
import type { ExpertWrite } from './extracted-rows.js';
import { ExtractionStore } from './extraction-store.js';
import { layerAlerts } from './pass-report.js';
import { runPipeline } from './pipeline.js';
import { buildRunWrite, type RunWrite } from './run-write.js';
import {
  checkQuotedRows,
  checkSummary,
  type RowChecks,
  ScanQuoteCheck,
} from './scan-quote-check.js';
import { UploadQuota, uploadReservationTokens } from './upload-quota.js';

/** The positions alone: all an expert search needs of a tender document, in one request per source. */
const ANSWER = 'positions' satisfies ExtractionAnswer;

function storedPosition(row: ExpertWrite, scanCheck?: ScanCheck): StoredSearchPosition {
  return {
    ...(scanCheck === undefined ? {} : { scanCheck }),
    title: row.title,
    roleSlug: row.roleSlug,
    count: row.count,
    isMandatory: row.isMandatory,
    minimumQualifications: row.minimumQualifications,
    personMonths: row.personMonths,
    assessment: row.assessment,
    ...positionProfileOf(row),
    evidenceQuote: row.evidenceQuote,
    grounding: row.grounding,
  };
}

/**
 * Reads the tender document of an expert search — an REOI, a Request for
 * Proposals or Terms of Reference an organization uploaded on its own — for
 * the positions it asks for. The same document pass as a tender's private
 * upload (L3: the model reads the document, every quote is checked against
 * its text), without a notice: nothing is seeded, and only the positions are
 * kept, on the search itself.
 *
 * A scan's positions are quoted from its transcription, so the pages they
 * come from are read a second time and each quote is marked with what that
 * reading says (`ScanQuoteCheck`).
 *
 * The reading is charged to the organization's monthly token budget, like
 * any model work done on its behalf. Either ending is written once: a retry
 * after it finds the search read and neither pays nor writes again. A file
 * the organization already searched (the same bytes, found positions) is not
 * read again: the earlier reading's positions are taken over, free — the same
 * RFP uploaded twice must not cost twice, nor fail on a spent budget.
 */
@Injectable()
export class ReadExpertSearchHandler {
  constructor(
    private readonly searches: ExpertSearchStore,
    private readonly store: ExtractionStore,
    private readonly clock: Clock,
    @Inject(REQUIREMENT_EXTRACTOR) private readonly extractor: RequirementExtractor | null,
    private readonly quota: UploadQuota,
    private readonly reporter: ErrorReporter,
    @Inject(ScanQuoteCheck) private readonly scanCheck: Pick<ScanQuoteCheck, 'check'>,
  ) {}

  async handle(payload: JobPayload<'read-expert-search'>, context: JobContext): Promise<JobResult> {
    const search = await this.searches.find(payload.searchId);
    if (search === null) {
      return { skipped: 'missing' };
    }
    if (
      search.organizationId !== payload.organizationId ||
      search.documentId !== payload.documentId
    ) {
      throw new UnrecoverableError(
        `Expert search ${payload.searchId} is not organization ${payload.organizationId}'s search of document ${payload.documentId}.`,
      );
    }
    if (search.readAt !== null) {
      return { skipped: 'already_read' };
    }
    const document = await this.store.upload(search.documentId);
    if (document?.ownerOrganizationId !== search.organizationId) {
      return this.#fail(search.id, 'unsupported_document');
    }
    const text = canonicalLines(document.text);
    const refusal = documentRefusal({
      id: document.id,
      kind: document.kind,
      status: document.status,
      text,
    });
    if (refusal !== null) {
      return this.#fail(search.id, 'unsupported_document', { refusal });
    }
    const groupWeights = dataSheetGroupWeights(text);
    const earlier = await this.searches.earlierReading(search);
    if (earlier !== null) {
      return this.#reuse(search, earlier, groupWeights);
    }
    if (this.extractor === null) {
      return this.#fail(search.id, 'service_unavailable');
    }
    const reservation = await this.quota.reserve(
      search.organizationId,
      uploadReservationTokens(text, this.extractor.requests(ANSWER).length),
      this.clock.now(),
    );
    if (reservation === null) {
      return this.#fail(search.id, 'quota_exhausted');
    }
    let write: RunWrite;
    try {
      const roleSlugs = await this.store.roleSlugs();
      const result = await runPipeline({
        layers: ['L3'],
        noticeBody: '',
        documents: [{ id: document.id, kind: document.kind, url: `upload:${document.id}`, text }],
        referenceYear: this.clock.now().getUTCFullYear(),
        seedKeys: new Set(),
        ruleSeedKeys: new Set(),
        roleSlugs,
        keys: keyCatalogue(await this.store.keyVocabulary()),
        extractor: this.extractor,
        answer: ANSWER,
        signal: context.signal,
        onLayerFailure: layerAlerts(this.reporter, `expert-search:${search.id}`, context),
      });
      write = buildRunWrite(result, {
        noticeId: `expert-search:${search.id}`,
        target: {
          kind: 'private',
          ownerOrganizationId: search.organizationId,
          documentId: document.id,
        },
        knownRoles: new Set(roleSlugs),
        finishedAt: this.clock.now(),
        withSummary: false,
        stats: { reason: 'expert_search' },
      });
    } catch (caught) {
      // Nothing was read to the end: the reservation goes back, and the job's retry reads again.
      await this.quota.release(reservation);
      throw ensureError(caught);
    }
    // The whole prompt counts, cached or not (see extract-upload.handler.ts).
    const { inputTokens, cacheReadTokens, cacheWriteTokens, outputTokens } = write.run;
    const billedInput = inputTokens + cacheReadTokens + cacheWriteTokens;
    await this.quota.settle(reservation, billedInput, outputTokens);
    if (write.run.status === 'failed') {
      return this.#fail(search.id, 'service_unavailable', { error: write.run.error });
    }
    const rows = write.rows.experts;
    const second = await this.#secondReading(search, rows, context);
    const positions = rows.map((row, index) => storedPosition(row, second?.verdicts[index]));
    const usage = {
      inputTokens: billedInput + (second?.inputTokens ?? 0),
      outputTokens: outputTokens + (second?.outputTokens ?? 0),
    };
    await this.searches.finish(
      search.id,
      { positions, model: write.run.model, ...usage, groupWeights },
      this.clock.now(),
    );
    return {
      status: write.run.status,
      positions: positions.length,
      verified: positions.filter((position) => position.grounding === 'verified').length,
      ...usage,
      ...(second === null ? {} : { scanCheck: checkSummary(second) }),
    };
  }

  /**
   * What a second reading of the scan says about the quotes to be shown; null
   * when the document is no scan or the check itself broke. The reading that
   * was just paid for stands either way: a broken check is reported, and its
   * positions are stored without a verdict.
   */
  async #secondReading(
    search: PendingSearch,
    rows: readonly ExpertWrite[],
    context: JobContext,
  ): Promise<RowChecks | null> {
    try {
      return await checkQuotedRows(this.scanCheck, search, rows, context.signal);
    } catch (caught) {
      this.reporter.captureError(ensureError(caught), { check: 'scan-quote', searchId: search.id });
      return null;
    }
  }

  /**
   * The organization searched the very same file before: that reading's
   * positions are this search's too, with no model call and no charge.
   */
  async #reuse(
    search: PendingSearch,
    earlier: EarlierReading,
    groupWeights: GroupWeights | null,
  ): Promise<JobResult> {
    await this.searches.finish(
      search.id,
      {
        positions: earlier.positions,
        model: earlier.model,
        inputTokens: 0,
        outputTokens: 0,
        groupWeights,
      },
      this.clock.now(),
    );
    return { status: 'reused', from: earlier.searchId, positions: earlier.positions.length };
  }

  async #fail(
    searchId: string,
    code: ErrorCode,
    detail: Readonly<Record<string, string | null>> = {},
  ): Promise<JobResult> {
    await this.searches.fail(searchId, code, this.clock.now());
    return { status: 'failed', code, ...detail };
  }
}
