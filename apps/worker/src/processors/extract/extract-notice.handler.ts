import { keyCatalogue, type RequirementExtractor } from '@pintell/ai/extraction';
import { ensureError, type ExtractionLayer, type JsonObject } from '@pintell/contracts';
import { layersToRead, pendingDecision, type ReadState } from '@pintell/domain/compliance';
import { canonical } from '@pintell/domain/text';
import type { JobPayload } from '@pintell/jobs';
import { Inject, Injectable } from '@nestjs/common';

import type { WorkerSettings } from '../../config/env.js';
import { Clock } from '../../infra/clock.js';
import { ErrorReporter } from '../../infra/error-reporter.js';
import { JobProducer } from '../../infra/job-producer.js';
import { WORKER_SETTINGS } from '../../infra/tokens.js';
import type { JobContext, JobResult } from '../../runtime/handler.js';
import { REQUIREMENT_EXTRACTOR } from './extract-config.js';
import {
  type ExtractionNotice,
  ExtractionStore,
  latestUsableFetch,
  type LinkedDocument,
} from './extraction-store.js';
import { type FollowUpStep, FollowUpQueue } from './follow-ups.js';
import type { LayerFailure } from './layer-runners.js';
import { chooseDocuments, seedKeysFor } from './notice-sources.js';
import { referenceYearOf, runPipeline } from './pipeline.js';
import { buildRunWrite, type RunWrite } from './run-write.js';
import { affordableLayers, type CapReached, SpendGuard } from './spend-cap.js';

/** What a finished pass reports back to the console. */
export function passSummary(runId: string, write: RunWrite): JsonObject {
  return {
    runId,
    status: write.run.status,
    layers: write.run.layers.join(','),
    requirements: write.rows.requirements.length,
    verified: write.rows.requirements.filter((row) => row.grounding === 'verified').length,
    experts: write.rows.experts.length,
    evaluationCriteria: write.rows.criteria.length,
    requiredDocuments: write.rows.requiredDocuments.length,
    summary: write.summary !== null,
    tenderRules: write.tenderRules !== null,
    costUsd: write.run.costUsd,
    error: write.run.error,
  };
}

/**
 * The error-tracker callback of one pass: a model failure a retry will not
 * fix (a refused request, a rejected key, a broken answer) is reported with
 * the layer, the reason and the notice, so a prompt or schema regression is
 * seen the day it ships rather than in a monthly grounding report.
 */
export function layerAlerts(
  reporter: ErrorReporter,
  noticeId: string,
  context: JobContext,
): (failure: LayerFailure) => void {
  return (failure) => {
    const error = new Error(`${failure.layer} ${failure.reason}: ${failure.message}`);
    error.name = 'ExtractionLayerFailure';
    context.log.error({ noticeId, ...failure }, 'extraction layer failed');
    reporter.captureError(error, {
      queue: context.queue,
      layer: failure.layer,
      reason: failure.reason,
      noticeId,
    });
  };
}

/**
 * Reads one notice's requirements, L1 → L2 → L3 (L-22..L-31), over the
 * notice body and its mirrored documents — never an organization's private
 * upload. Skips what is already read at this depth over the sources the
 * notice has now (L-30), unless forced; past a spend ceiling only the free
 * rule layer runs; persists the pass in one short transaction after every
 * model call has returned.
 */
@Injectable()
export class ExtractNoticeHandler {
  constructor(
    private readonly store: ExtractionStore,
    private readonly jobs: JobProducer,
    private readonly followUps: FollowUpQueue,
    private readonly clock: Clock,
    @Inject(WORKER_SETTINGS) private readonly settings: WorkerSettings,
    @Inject(REQUIREMENT_EXTRACTOR) private readonly extractor: RequirementExtractor | null,
    private readonly spend: SpendGuard,
    private readonly reporter: ErrorReporter,
  ) {}

  async handle(payload: JobPayload<'extract-notice'>, context: JobContext): Promise<JobResult> {
    const notice = await this.store.notice(payload.noticeId);
    if (notice === null) {
      return { skipped: 'missing' };
    }
    const paid = await this.#paidAllowed(payload, notice.id);
    const wanted = paid ? payload.layers : payload.layers.filter((layer) => layer === 'L1');
    if (wanted.length === 0) {
      return { skipped: 'extraction_disabled' };
    }
    const cap = this.extractor === null ? null : await this.spend.reached(wanted, this.clock.now());
    const layers = affordableLayers(wanted, cap);
    if (layers.length === 0) {
      return { skipped: 'spend_cap', cap, layers: wanted.join(',') };
    }
    const readsDocuments = layers.includes('L3');
    const linked = await this.store.linkedDocuments(notice.id, readsDocuments);
    const runs = await this.store.publicRuns(notice.id);
    const state: ReadState = {
      requested: layers,
      runs,
      latestDocumentAt: latestUsableFetch(linked),
    };
    const force = payload.force && cap === null;
    const decision = pendingDecision(state, force);
    if (decision !== 'read') {
      return cap === null
        ? { skipped: decision, layers: layers.join(',') }
        : { skipped: 'spend_cap', cap, layers: wanted.join(',') };
    }
    // Only what is still unread — a degraded run's lost layer, or L3 for a new
    // document: the layers already stored are never paid for twice.
    const reading = layersToRead(state, force);
    const write = await this.#read(
      notice,
      reading,
      reading.includes('L3') ? linked : [],
      payload,
      context,
      cap,
    );
    this.spend.noteFailure(write.write.run.error, this.clock.now());
    const queued = await this.followUps.dispatch(
      await this.#steps(notice, write.write, paid, context),
      context,
    );
    context.log.info({ ...passSummary(write.runId, write.write) }, 'notice extracted');
    return { ...passSummary(write.runId, write.write), followUps: queued };
  }

  /**
   * Whether the model layers may run. While automatic extraction is on, for
   * every notice; otherwise only for a tender an organization asked to have
   * analysed (its read is then shared) or an operator chose. Anything else —
   * an automatic follow-up, or a job queued before the switch went off — is
   * read by the free rules alone.
   */
  async #paidAllowed(payload: JobPayload<'extract-notice'>, noticeId: string): Promise<boolean> {
    if (this.settings.features.extraction) {
      return true;
    }
    if (payload.reason === 'operator' || payload.reason === 'requested') {
      return true;
    }
    return this.store.isRequested(noticeId);
  }

  async #read(
    notice: ExtractionNotice,
    layers: readonly ExtractionLayer[],
    linked: readonly LinkedDocument[],
    payload: JobPayload<'extract-notice'>,
    context: JobContext,
    cap: CapReached | null,
  ): Promise<{ readonly runId: string; readonly write: RunWrite }> {
    const choice = layers.includes('L3')
      ? chooseDocuments(linked, { rfpInTor: this.settings.features.rfpInTorCompliance })
      : { documents: [], refused: 0, overCap: 0 };
    const seeds = seedKeysFor(await this.store.publicKeys(notice.id), layers);
    const roleSlugs = await this.store.roleSlugs();
    const keys = keyCatalogue(await this.store.keyVocabulary());
    const runId = await this.store.startRun({
      noticeId: notice.id,
      documentId: null,
      ownerOrganizationId: null,
      layers,
      createdAt: this.clock.now(),
    });
    let write: RunWrite;
    try {
      const result = await runPipeline({
        layers,
        noticeBody: canonical(notice.bodyHtml),
        documents: choice.documents,
        referenceYear: referenceYearOf(notice.noticeDate),
        seedKeys: seeds.keys,
        ruleSeedKeys: seeds.ruleKeys,
        roleSlugs,
        keys,
        extractor: this.extractor,
        signal: context.signal,
        onLayerFailure: layerAlerts(this.reporter, notice.id, context),
      });
      write = buildRunWrite(result, {
        noticeId: notice.id,
        target: { kind: 'public' },
        knownRoles: new Set(roleSlugs),
        finishedAt: this.clock.now(),
        withSummary: true,
        stats: {
          reason: payload.reason,
          force: payload.force,
          seedKeys: seeds.keys.size + seeds.ruleKeys.size,
          documentsOffered: choice.documents.length,
          documentsRefused: choice.refused,
          documentsOverCap: choice.overCap,
          spendCap: cap,
        },
      });
    } catch (caught) {
      const error = ensureError(caught);
      await this.store.failRun(runId, `${error.name}: ${error.message}`, this.clock.now());
      throw error;
    }
    await this.store.finishRun(runId, write);
    return { runId, write };
  }

  /**
   * Scores that read this notice's requirements are stale now; an unindexed
   * notice is queued for indexing; a notice with rows but no summary gets one.
   * Paid follow-ups stay behind their own switches.
   */
  async #steps(
    notice: ExtractionNotice,
    write: RunWrite,
    paid: boolean,
    context: JobContext,
  ): Promise<FollowUpStep[]> {
    const options = { requestId: context.requestId };
    const steps: FollowUpStep[] = [];
    const { features } = this.settings;
    if (write.run.status !== 'failed') {
      const organizations = await this.store.scoredOrganizations(notice.id);
      if (organizations.length > 0) {
        steps.push({
          name: 'recompute-scores',
          run: () =>
            this.jobs.enqueueMany(
              'maintenance',
              'recompute-scores',
              organizations.map((organizationId) => ({ organizationId })),
              options,
            ),
        });
      }
    }
    if (features.indexing && !(await this.store.isIndexed(notice.id))) {
      steps.push({
        name: 'index-notice',
        run: () => this.jobs.enqueue('index', 'index-notice', { noticeId: notice.id }, options),
      });
    }
    const wantsSummary =
      paid &&
      this.extractor !== null &&
      write.summary === null &&
      write.rows.requirements.some((row) => row.grounding === 'verified');
    if (wantsSummary && !(await this.store.summaryState(notice.id)).hasSummary) {
      steps.push({
        name: 'summarise-notice',
        run: () =>
          this.jobs.enqueue('extract', 'summarise-notice', { noticeId: notice.id }, options),
      });
    }
    return steps;
  }
}
