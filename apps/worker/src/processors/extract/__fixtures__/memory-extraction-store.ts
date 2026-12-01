import type { VocabularyEntry } from '@pintell/ai/extraction';
import {
  CANONICAL_REQUIREMENT_KEYS,
  type ExtractionLayer,
  extractionLayerSchema,
  type ExtractionRunStatus,
  type JsonObject,
} from '@pintell/contracts';
import { countedRun, isAccountRefusal } from '@pintell/db';
import { isCompletedRun, layerLabel, type RunRecord } from '@pintell/domain/compliance';
import { z } from 'zod';

import {
  type CandidateQuery,
  type ExtractionNotice,
  ExtractionStore,
  type KeyRow,
  type LinkedDocument,
  type ReadCandidate,
  type RunStart,
  type SummaryState,
  type UploadedDocument,
} from '../extraction-store.js';
import type { RunWrite } from '../run-write.js';
import { MemorySpendLedger } from './memory-spend-ledger.js';

export interface StoredRun {
  readonly id: string;
  readonly start: RunStart;
  status: ExtractionRunStatus;
  layers: readonly ExtractionLayer[];
  write: RunWrite | null;
  error: string | null;
}

const layerReports = z.array(
  z.object({ layer: extractionLayerSchema, error: z.string().nullable() }),
);
const layerList = z.array(extractionLayerSchema);

/** As the database reads them from `stats`: the layers that reported an error. */
function failedOf(run: StoredRun): ExtractionLayer[] {
  const reports = layerReports.safeParse(run.write?.run.stats.layers ?? []);
  return reports.success
    ? reports.data.flatMap((report) => (report.error === null ? [] : [report.layer]))
    : [];
}

/** As the database reads them from `stats`: the layers cut off, or refused for the account, rather than tried. */
function interruptedOf(run: StoredRun): ExtractionLayer[] {
  const layers = layerList.safeParse(run.write?.run.stats.interruptedLayers ?? []);
  const reports = layerReports.safeParse(run.write?.run.stats.layers ?? []);
  const refused = reports.success
    ? reports.data.flatMap((report) => (isAccountRefusal(report.error) ? [report.layer] : []))
    : [];
  return [...new Set([...(layers.success ? layers.data : []), ...refused])];
}

export interface SentNotification {
  readonly userIds: readonly string[];
  readonly organizationId: string;
  readonly type: string;
  readonly payload: JsonObject;
}

/** An in-memory `ExtractionStore` with the replacement rules of the real one. */
export class MemoryExtractionStore extends ExtractionStore {
  readonly notices = new Map<string, ExtractionNotice>();
  readonly documents = new Map<string, LinkedDocument[]>();
  readonly uploads = new Map<string, UploadedDocument>();
  readonly runs: StoredRun[] = [];
  /** Stored public and private requirement keys, as `publicKeys` reads them. */
  keys: (KeyRow & {
    readonly noticeId: string;
    readonly owner: string | null;
    readonly documentId: string | null;
  })[] = [];
  readonly summaries = new Map<string, RunWrite['summary']>();
  readonly notifications: SentNotification[] = [];
  readonly scored = new Map<string, string[]>();
  readonly indexed = new Set<string>();
  /** Notices some organization asked to have analysed. */
  readonly requested = new Set<string>();
  readonly memberships = new Map<string, string[]>();
  roles: string[] = ['team_leader', 'road_engineer'];
  vocabulary: VocabularyEntry[] = CANONICAL_REQUIREMENT_KEYS.map((key) => ({
    key,
    labelEn: key,
    description: null,
  }));
  candidates: ReadCandidate[] = [];
  readonly candidateQueries: CandidateQuery[] = [];
  /** The spend books; `finishRun` settles a run's hold into them as the database does. */
  readonly ledger = new MemorySpendLedger();

  notice(noticeId: string): Promise<ExtractionNotice | null> {
    return Promise.resolve(this.notices.get(noticeId) ?? null);
  }

  linkedDocuments(noticeId: string, withText: boolean): Promise<LinkedDocument[]> {
    const linked = this.documents.get(noticeId) ?? [];
    return Promise.resolve(
      withText ? linked : linked.map((document) => ({ ...document, text: null })),
    );
  }

  publicRuns(noticeId: string): Promise<RunRecord[]> {
    return Promise.resolve(
      this.runs
        .filter(
          (run) =>
            run.start.noticeId === noticeId &&
            run.start.ownerOrganizationId === null &&
            run.start.purpose !== 'summary',
        )
        .flatMap((run) => {
          const stored = {
            noticeId,
            layers: run.layers,
            status: run.status,
            createdAt: run.start.createdAt,
            failedLayers: failedOf(run),
          };
          const counted = countedRun(stored, interruptedOf(run));
          return counted === null ? [] : [{ ...counted, layers: layerLabel(counted.layers) }];
        }),
    );
  }

  publicKeys(noticeId: string): Promise<KeyRow[]> {
    return Promise.resolve(
      this.keys
        .filter((row) => row.noticeId === noticeId && row.owner === null)
        .map(({ key, grounding, layer }) => ({ key, grounding, layer })),
    );
  }

  roleSlugs(): Promise<string[]> {
    return Promise.resolve(this.roles);
  }

  keyVocabulary(): Promise<VocabularyEntry[]> {
    return Promise.resolve(this.vocabulary);
  }

  readCandidates(query: CandidateQuery): Promise<ReadCandidate[]> {
    this.candidateQueries.push(query);
    return Promise.resolve(this.candidates.slice(0, query.limit));
  }

  upload(documentId: string): Promise<UploadedDocument | null> {
    return Promise.resolve(this.uploads.get(documentId) ?? null);
  }

  uploadReadSince(documentId: string, since: Date): Promise<boolean> {
    return Promise.resolve(
      this.runs.some(
        (run) =>
          run.start.documentId === documentId &&
          isCompletedRun(run.status) &&
          run.start.createdAt >= since,
      ),
    );
  }

  summaryState(noticeId: string): Promise<SummaryState> {
    return Promise.resolve({
      hasSummary: this.summaries.has(noticeId),
      requirements: this.keys.filter((row) => row.noticeId === noticeId && row.owner === null)
        .length,
    });
  }

  startRun(start: RunStart): Promise<string> {
    const id = `run-${String(this.runs.length + 1)}`;
    this.runs.push({
      id,
      start,
      status: 'running',
      layers: start.layers,
      write: null,
      error: null,
    });
    return Promise.resolve(id);
  }

  finishRun(runId: string, write: RunWrite, spendHoldId?: string): Promise<void> {
    if (spendHoldId !== undefined) {
      this.ledger.settle(spendHoldId, Number(write.run.costUsd));
    }
    const run = this.#run(runId);
    run.status = write.run.status;
    run.layers = write.run.layers;
    run.write = write;
    run.error = write.run.error;
    const { scope, noticeId } = write;
    this.keys = this.keys.filter((row) =>
      scope.kind === 'private'
        ? !(
            row.noticeId === noticeId &&
            row.owner === scope.ownerOrganizationId &&
            row.documentId === scope.documentId
          )
        : !(
            row.noticeId === noticeId &&
            row.owner === null &&
            scope.replaceLayers.includes(row.layer)
          ),
    );
    const owner = scope.kind === 'private' ? scope.ownerOrganizationId : null;
    for (const row of write.rows.requirements) {
      this.keys.push({
        noticeId,
        owner,
        documentId: row.sourceDocumentId,
        key: row.key,
        grounding: row.grounding,
        layer: row.layer,
      });
    }
    if (write.summary !== null) {
      this.summaries.set(noticeId, write.summary);
    }
    return Promise.resolve();
  }

  failRun(runId: string, error: string, _now: Date, spendHoldId?: string): Promise<void> {
    if (spendHoldId !== undefined) {
      this.ledger.holds.delete(spendHoldId);
    }
    const run = this.#run(runId);
    run.status = 'failed';
    run.error = error;
    return Promise.resolve();
  }

  scoredOrganizations(noticeId: string): Promise<string[]> {
    return Promise.resolve(this.scored.get(noticeId) ?? []);
  }

  isRequested(noticeId: string): Promise<boolean> {
    return Promise.resolve(this.requested.has(noticeId));
  }

  isIndexed(noticeId: string): Promise<boolean> {
    return Promise.resolve(this.indexed.has(noticeId));
  }

  members(organizationId: string): Promise<string[]> {
    return Promise.resolve(this.memberships.get(organizationId) ?? []);
  }

  notify(
    userIds: readonly string[],
    organizationId: string,
    type: string,
    payload: JsonObject,
  ): Promise<void> {
    this.notifications.push({ userIds: [...userIds], organizationId, type, payload });
    return Promise.resolve();
  }

  #run(runId: string): StoredRun {
    const run = this.runs.find((candidate) => candidate.id === runId);
    if (run === undefined) {
      throw new Error(`no run ${runId}`);
    }
    return run;
  }
}
