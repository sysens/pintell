import { documentRefusal, keyCatalogue, type RequirementExtractor } from '@pintell/ai/extraction';
import { ensureError, type ErrorCode } from '@pintell/contracts';
import { establishedSeeds } from '@pintell/domain/compliance';
import { canonical } from '@pintell/domain/text';
import type { JobPayload } from '@pintell/jobs';
import { Inject, Injectable } from '@nestjs/common';
import { UnrecoverableError } from 'bullmq';

import { Clock } from '../../infra/clock.js';
import { ErrorReporter } from '../../infra/error-reporter.js';
import { JobProducer } from '../../infra/job-producer.js';
import type { JobContext, JobResult } from '../../runtime/handler.js';
import { notificationRow } from '../shared/notifications.js';
import { layerAlerts, passSummary } from './pass-report.js';
import { REQUIREMENT_EXTRACTOR } from './extract-config.js';
import {
  type ExtractionNotice,
  ExtractionStore,
  type UploadedDocument,
} from './extraction-store.js';
import { FollowUpQueue } from './follow-ups.js';
import { referenceYearOf, runPipeline } from './pipeline.js';
import { buildRunWrite, type RunWrite } from './run-write.js';
import { checkQuotedRows, checkSummary, ScanQuoteCheck } from './scan-quote-check.js';
import { type QuotaReservation, UploadQuota, uploadReservationTokens } from './upload-quota.js';

type UploadOutcome =
  | { readonly kind: 'ready'; readonly requirementsFound: number }
  | { readonly kind: 'failed'; readonly code: ErrorCode };

/**
 * L3 over one organization's private upload (L-21, legacy "phase two"):
 * only the document is read, seeded with the keys the public pass already
 * established so the vendor is not billed for the turnover figure the notice
 * body stated. Rows are stored with the owner organization and are visible to
 * it alone (R6). The organization's members are told when it is done.
 *
 * When the upload is a transcribed scan, the pages its quotes come from are
 * read a second time and each row is stored with what that reading says
 * (`ScanQuoteCheck`), as an expert search's positions are.
 *
 * Uploads are user-initiated and quota-governed, so EXTRACTION_ENABLED does
 * not gate this job; without a model key the run is recorded as failed and
 * the members are told the service is unavailable.
 */
@Injectable()
export class ExtractUploadHandler {
  constructor(
    private readonly store: ExtractionStore,
    private readonly jobs: JobProducer,
    private readonly followUps: FollowUpQueue,
    private readonly clock: Clock,
    @Inject(REQUIREMENT_EXTRACTOR) private readonly extractor: RequirementExtractor | null,
    private readonly quota: UploadQuota,
    private readonly reporter: ErrorReporter,
    @Inject(ScanQuoteCheck) private readonly scanCheck: Pick<ScanQuoteCheck, 'check'>,
  ) {}

  async handle(payload: JobPayload<'extract-upload'>, context: JobContext): Promise<JobResult> {
    const document = await this.store.upload(payload.documentId);
    if (document === null) {
      return { skipped: 'missing' };
    }
    if (document.origin !== 'uploaded' || document.ownerOrganizationId !== payload.organizationId) {
      throw new UnrecoverableError(
        `Document ${payload.documentId} is not an upload of organization ${payload.organizationId}.`,
      );
    }
    const notice = await this.store.notice(payload.noticeId);
    if (notice === null) {
      return { skipped: 'missing_notice' };
    }
    // A retry after the rows were written must not pay, or notify, twice.
    if (
      document.fetchedAt !== null &&
      (await this.store.uploadReadSince(document.id, document.fetchedAt))
    ) {
      return { skipped: 'already_extracted' };
    }
    const text = document.text === null ? '' : canonical(document.text);
    const refusal = documentRefusal({
      id: document.id,
      kind: document.kind,
      status: document.status,
      text,
    });
    if (refusal !== null) {
      // Nothing readable: no run row, because nothing was read.
      await this.#notify(document, payload, { kind: 'failed', code: 'unsupported_document' });
      return { status: 'refused', refusal };
    }
    // Model work on a vendor's behalf is charged to that vendor's monthly budget;
    // without a model key nothing is called, so nothing is reserved.
    const reservation =
      this.extractor === null
        ? null
        : await this.quota.reserve(
            payload.organizationId,
            // Everything is asked of an upload: every request that takes is reserved for.
            uploadReservationTokens(text, this.extractor.requests().length),
            this.clock.now(),
          );
    if (this.extractor !== null && reservation === null) {
      await this.#notify(document, payload, { kind: 'failed', code: 'quota_exhausted' });
      return { status: 'quota_exhausted' };
    }
    const { runId, write } = await this.#extract(
      document,
      text,
      payload,
      notice,
      reservation,
      context,
    );
    const verified = write.rows.requirements.filter((row) => row.grounding === 'verified');
    const stored = write.run.status !== 'failed';
    await this.#notify(
      document,
      payload,
      stored
        ? { kind: 'ready', requirementsFound: verified.length }
        : { kind: 'failed', code: 'service_unavailable' },
    );
    const queued = await this.followUps.dispatch(
      stored
        ? [
            {
              name: 'recompute-scores',
              run: () =>
                this.jobs.enqueue(
                  'maintenance',
                  'recompute-scores',
                  { organizationId: payload.organizationId },
                  { requestId: context.requestId },
                ),
            },
          ]
        : [],
      context,
    );
    return { ...passSummary(runId, write), followUps: queued };
  }

  async #extract(
    document: UploadedDocument,
    text: string,
    payload: JobPayload<'extract-upload'>,
    notice: ExtractionNotice,
    reservation: QuotaReservation | null,
    context: JobContext,
  ): Promise<{ readonly runId: string; readonly write: RunWrite }> {
    // What the notice's rules read, the upload is still asked for: a document's
    // version of a criterion carries what the notice leaves out.
    const seeds = establishedSeeds(await this.store.publicKeys(payload.noticeId));
    const roleSlugs = await this.store.roleSlugs();
    const keys = keyCatalogue(await this.store.keyVocabulary());
    const runId = await this.store.startRun({
      noticeId: payload.noticeId,
      documentId: document.id,
      ownerOrganizationId: payload.organizationId,
      layers: ['L3'],
      createdAt: this.clock.now(),
    });
    // A private upload keeps no scope summary (the notice's own is public), so none is asked for.
    const withSummary = false;
    let write: RunWrite;
    try {
      const result = await runPipeline({
        layers: ['L3'],
        noticeBody: canonical(notice.bodyHtml),
        documents: [{ id: document.id, kind: document.kind, url: `upload:${document.id}`, text }],
        referenceYear: referenceYearOf(notice.noticeDate),
        seedKeys: seeds.keys,
        ruleSeedKeys: seeds.ruleKeys,
        roleSlugs,
        keys,
        extractor: this.extractor,
        signal: context.signal,
        onLayerFailure: layerAlerts(this.reporter, payload.noticeId, context),
        withSummary,
      });
      write = buildRunWrite(result, {
        noticeId: payload.noticeId,
        target: {
          kind: 'private',
          ownerOrganizationId: payload.organizationId,
          documentId: document.id,
        },
        knownRoles: new Set(roleSlugs),
        finishedAt: this.clock.now(),
        withSummary,
        stats: { reason: 'upload', seedKeys: seeds.keys.size + seeds.ruleKeys.size },
      });
    } catch (caught) {
      const error = ensureError(caught);
      if (reservation !== null) {
        await this.quota.release(reservation);
      }
      await this.store.failRun(runId, `${error.name}: ${error.message}`, this.clock.now());
      throw error;
    }
    if (reservation !== null) {
      // The whole prompt counts, cached or not: `inputTokens` is only the
      // uncached remainder, and a quota settled on it would under-bill every
      // call after the first read of the cached system prompt.
      const { inputTokens, cacheReadTokens, cacheWriteTokens, outputTokens } = write.run;
      await this.quota.settle(
        reservation,
        inputTokens + cacheReadTokens + cacheWriteTokens,
        outputTokens,
      );
    }
    const checked = await this.#secondReading(write, payload, context);
    await this.store.finishRun(runId, checked);
    return { runId, write: checked };
  }

  /**
   * The run with every shown quote of a scan marked by a second reading of
   * its page; the run as it is for any other document, or when the check
   * itself broke: the reading that was just paid for is stored either way.
   */
  async #secondReading(
    write: RunWrite,
    payload: JobPayload<'extract-upload'>,
    context: JobContext,
  ): Promise<RunWrite> {
    const { requirements, experts, criteria, requiredDocuments } = write.rows;
    const all = [...requirements, ...experts, ...criteria, ...requiredDocuments];
    try {
      const second = await checkQuotedRows(this.scanCheck, payload, all, context.signal);
      if (second === null) {
        return write;
      }
      // Laid back in the order the rows were gathered in.
      let at = 0;
      const marked = <Row extends object>(rows: readonly Row[]): Row[] =>
        rows.map((row) => {
          const scanCheck = second.verdicts[at];
          at += 1;
          return scanCheck === undefined ? row : { ...row, scanCheck };
        });
      return {
        ...write,
        run: { ...write.run, stats: { ...write.run.stats, scanCheck: checkSummary(second) } },
        rows: {
          otherKeys: write.rows.otherKeys,
          requirements: marked(requirements),
          experts: marked(experts),
          criteria: marked(criteria),
          requiredDocuments: marked(requiredDocuments),
        },
      };
    } catch (caught) {
      this.reporter.captureError(ensureError(caught), {
        check: 'scan-quote',
        noticeId: payload.noticeId,
      });
      return write;
    }
  }

  /** Every member of the uploading organization; the uploader alone if none is mirrored yet. */
  async #notify(
    document: UploadedDocument,
    payload: JobPayload<'extract-upload'>,
    outcome: UploadOutcome,
  ): Promise<void> {
    const members = await this.store.members(payload.organizationId);
    const recipients =
      members.length > 0 || document.uploadedByUserId === null
        ? members
        : [document.uploadedByUserId];
    const now = this.clock.now();
    const base = {
      documentId: document.id,
      noticeId: payload.noticeId,
      filename: document.filename,
    };
    const row =
      outcome.kind === 'ready'
        ? notificationRow(
            'document_ready',
            { ...base, requirementsFound: outcome.requirementsFound },
            now,
          )
        : notificationRow('document_failed', { ...base, code: outcome.code }, now);
    await this.store.notify(recipients, payload.organizationId, row.type, row.payload);
  }
}
