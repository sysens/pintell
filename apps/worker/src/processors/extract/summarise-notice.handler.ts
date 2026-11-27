import {
  boundSource,
  type ExtractionAnswer,
  type ExtractionResult,
  keyCatalogue,
  planDocument,
  type RequirementExtractor,
} from '@pintell/ai/extraction';
import { ensureError, type ExtractionLayer, type JsonObject } from '@pintell/contracts';
import { canonical } from '@pintell/domain/text';
import type { JobPayload } from '@pintell/jobs';
import { Inject, Injectable } from '@nestjs/common';

import type { WorkerSettings } from '../../config/env.js';
import { Clock } from '../../infra/clock.js';
import { WORKER_SETTINGS } from '../../infra/tokens.js';
import type { JobContext, JobResult } from '../../runtime/handler.js';
import { extractionCall } from './call-estimate.js';
import { REQUIREMENT_EXTRACTOR } from './extract-config.js';
import { type ExtractionNotice, ExtractionStore } from './extraction-store.js';
import { chooseDocuments } from './notice-sources.js';
import { cacheTokensOf, summaryWrite, usageOfCalls } from './readings.js';
import { microToUsd, NO_ROWS, type RunWrite } from './run-write.js';
import { SpendGuard, type SpendHold } from './spend-cap.js';

/** The one answer that carries the scope summary; it returns no requirement, so no key is excluded. */
const ANSWER = 'selection' satisfies ExtractionAnswer;

/** The source a summary is written from, and the layer its run is recorded under. */
interface SummarySource {
  readonly layer: ExtractionLayer;
  readonly kind: 'notice_body' | 'document';
  readonly text: string;
  readonly documentId: string | null;
}

/**
 * The notice body when it has text; otherwise the best mirrored document that
 * fits in one request. A document too long to read whole has no single call
 * that could summarise it, so it is not summarised here.
 */
async function summarySource(
  store: ExtractionStore,
  notice: ExtractionNotice,
): Promise<SummarySource | null> {
  const body = boundSource(canonical(notice.bodyHtml)).text;
  if (body.trim() !== '') {
    return { layer: 'L2', kind: 'notice_body', text: body, documentId: null };
  }
  const [best] = chooseDocuments(await store.linkedDocuments(notice.id, true)).documents;
  if (best === undefined || !planDocument(best.text).wholeDocument) {
    return null;
  }
  return { layer: 'L3', kind: 'document', text: best.text, documentId: best.id };
}

/**
 * Scope-of-work summary for a notice that has requirements but no summary
 * (technical task Module 1) — typically one read by L1 alone, where no model
 * call wrote one.
 *
 * Decision: `RequirementExtractor` has no summary-only mode, so this makes
 * the one Module 1 request that carries the summary (the `selection` answer:
 * same prompt version and output path, `withScopeSummary`) and keeps **only**
 * the summary and the answer's confidence. The drafts it returns beside it
 * (evaluation criteria, required documents) are counted in the run's stats
 * and discarded: rows persisted outside `extract-notice` would bypass the
 * pass's grounding ledger, supersession and replacement rules. The call is
 * recorded as a run of purpose `summary`, so its cost is visible and counted
 * against the spend ceilings, while it never passes for the notice's latest
 * extraction.
 *
 * Paid: runs only with EXTRACTION_ENABLED, a model key and room under the ceilings.
 */
@Injectable()
export class SummariseNoticeHandler {
  constructor(
    private readonly store: ExtractionStore,
    private readonly clock: Clock,
    @Inject(WORKER_SETTINGS) private readonly settings: WorkerSettings,
    @Inject(REQUIREMENT_EXTRACTOR) private readonly extractor: RequirementExtractor | null,
    private readonly spend: SpendGuard,
  ) {}

  async handle(payload: JobPayload<'summarise-notice'>, context: JobContext): Promise<JobResult> {
    if (!this.settings.features.extraction) {
      return { skipped: 'extraction_disabled' };
    }
    if (this.extractor === null) {
      return { skipped: 'no_model' };
    }
    const notice = await this.store.notice(payload.noticeId);
    if (notice === null) {
      return { skipped: 'missing' };
    }
    const state = await this.store.summaryState(notice.id);
    if (state.hasSummary) {
      return { skipped: 'has_summary' };
    }
    if (state.requirements === 0) {
      return { skipped: 'no_requirements' };
    }
    const source = await summarySource(this.store, notice);
    if (source === null) {
      return { skipped: 'no_source' };
    }
    const roleSlugs = await this.store.roleSlugs();
    const keys = keyCatalogue(await this.store.keyVocabulary());
    // The call's worst case is held before it is made; the run's booking drops it.
    const hold = this.spend.open('extraction');
    // One request: the summary travels in the selection answer (`ANSWER`).
    const cap = await hold.cover([extractionCall(source.text.length)]);
    if (cap !== null) {
      return { skipped: 'spend_cap', cap };
    }
    const runId = await this.#startRun(notice.id, source.layer, hold);
    const started = performance.now();
    let result: ExtractionResult;
    try {
      result = await this.extractor.extract(
        {
          sourceText: source.text,
          kind: source.kind,
          roleSlugs,
          keys,
          withScopeSummary: true,
          answer: ANSWER,
        },
        { signal: context.signal },
      );
    } catch (caught) {
      const error = ensureError(caught);
      await this.store.failRun(runId, `${error.name}: ${error.message}`, this.clock.now(), hold.id);
      throw error;
    }
    const write = summaryRunWrite(notice.id, source, result, {
      durationMs: Math.round(performance.now() - started),
      finishedAt: this.clock.now(),
    });
    await this.store.finishRun(runId, write, hold.id);
    return {
      runId,
      status: write.run.status,
      summarised: write.summary !== null,
      costUsd: write.run.costUsd,
      error: write.run.error,
    };
  }

  /** The run row, or — when it cannot be written — the hold given back before the error. */
  async #startRun(noticeId: string, layer: ExtractionLayer, hold: SpendHold): Promise<string> {
    try {
      return await this.store.startRun({
        noticeId,
        documentId: null,
        ownerOrganizationId: null,
        layers: [layer],
        createdAt: this.clock.now(),
        purpose: 'summary',
      });
    } catch (caught) {
      await this.spend.release(hold);
      throw ensureError(caught);
    }
  }
}

/** The run row of a summary call: no rows, only the summary. */
export function summaryRunWrite(
  noticeId: string,
  source: SummarySource,
  result: ExtractionResult,
  timing: { readonly durationMs: number; readonly finishedAt: Date },
): RunWrite {
  const calls = result.meta === null ? [] : [result.meta];
  const usage = usageOfCalls(calls);
  const stats: JsonObject = {
    purpose: 'summary',
    source: source.kind,
    sourceDocumentId: source.documentId,
    ...(result.ok
      ? {
          draftsDiscarded:
            result.value.requirements.length +
            result.value.expertPositions.length +
            result.value.evaluationCriteria.length +
            result.value.requiredDocuments.length,
          extractionConfidence: result.value.extractionConfidence,
        }
      : {}),
  };
  const summary = result.ok
    ? summaryWrite(result.value.scopeSummary, result.value.extractionConfidence)
    : null;
  return {
    noticeId,
    run: {
      layers: [source.layer],
      model: usage.model,
      promptVersion: usage.promptVersion,
      status: result.ok ? 'ok' : 'failed',
      inputTokens: usage.inputTokens,
      outputTokens: usage.outputTokens,
      ...cacheTokensOf(calls),
      costUsd: microToUsd(usage.costMicroUsd),
      durationMs: timing.durationMs,
      error: result.ok
        ? summary === null
          ? 'the answer carried no scope summary'
          : null
        : `${result.reason}: ${result.message}`,
      stats,
      finishedAt: timing.finishedAt,
    },
    rows: NO_ROWS,
    scope: { kind: 'public', replaceLayers: [] },
    summary,
    // A summary call keeps the summary only, as it keeps none of the criteria.
    tenderRules: null,
  };
}
