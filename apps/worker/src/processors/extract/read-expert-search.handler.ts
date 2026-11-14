import { documentRefusal, keyCatalogue, type RequirementExtractor } from '@pintell/ai/extraction';
import {
  ensureError,
  type ErrorCode,
  positionProfileOf,
  type StoredSearchPosition,
} from '@pintell/contracts';
import { canonical } from '@pintell/domain/text';
import type { JobPayload } from '@pintell/jobs';
import { Inject, Injectable } from '@nestjs/common';
import { UnrecoverableError } from 'bullmq';

import { Clock } from '../../infra/clock.js';
import { ErrorReporter } from '../../infra/error-reporter.js';
import type { JobContext, JobResult } from '../../runtime/handler.js';
import { ExpertSearchStore } from './expert-search-store.js';
import { REQUIREMENT_EXTRACTOR } from './extract-config.js';
import type { ExpertWrite } from './extracted-rows.js';
import { ExtractionStore } from './extraction-store.js';
import { layerAlerts } from './pass-report.js';
import { runPipeline } from './pipeline.js';
import { buildRunWrite, type RunWrite } from './run-write.js';
import { UploadQuota, uploadReservationTokens } from './upload-quota.js';

function storedPosition(row: ExpertWrite): StoredSearchPosition {
  return {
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
 * The reading is charged to the organization's monthly token budget, like
 * any model work done on its behalf. Either ending is written once: a retry
 * after it finds the search read and neither pays nor writes again.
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
    const text = document.text === null ? '' : canonical(document.text);
    const refusal = documentRefusal({
      id: document.id,
      kind: document.kind,
      status: document.status,
      text,
    });
    if (refusal !== null) {
      return this.#fail(search.id, 'unsupported_document', { refusal });
    }
    if (this.extractor === null) {
      return this.#fail(search.id, 'service_unavailable');
    }
    const reservation = await this.quota.reserve(
      search.organizationId,
      uploadReservationTokens(text),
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
        // The positions alone: all an expert search needs, and the one answer
        // whose schema the API compiles (output-schema.ts, `EXTRACTION_ANSWERS`).
        answer: 'positions',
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
    const positions = write.rows.experts.map(storedPosition);
    await this.searches.finish(
      search.id,
      { positions, model: write.run.model, inputTokens: billedInput, outputTokens },
      this.clock.now(),
    );
    return {
      status: write.run.status,
      positions: positions.length,
      verified: positions.filter((position) => position.grounding === 'verified').length,
      inputTokens: billedInput,
      outputTokens,
    };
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
