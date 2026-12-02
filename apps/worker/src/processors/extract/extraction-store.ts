import { MIN_USEFUL_CHARS, type VocabularyEntry } from '@pintell/ai/extraction';
import type {
  DocumentKind,
  DocumentOrigin,
  DocumentStatus,
  ExtractionLayer,
  ExtractionRunPurpose,
  Grounding,
  JsonObject,
} from '@pintell/contracts';
import type { RunRecord } from '@pintell/domain/compliance';

import type { RunWrite } from './run-write.js';

/** A notice as extraction reads it. */
export interface ExtractionNotice {
  readonly id: string;
  readonly noticeType: string | null;
  /** `YYYY-MM-DD`. */
  readonly noticeDate: string | null;
  readonly bodyHtml: string | null;
  readonly deadlineAt: Date | null;
}

/** A mirrored (public) document linked to a notice; private uploads never appear here. */
export interface LinkedDocument {
  readonly id: string;
  readonly kind: DocumentKind;
  /** Null for a file captured in the bank's session, which has no URL. */
  readonly url: string | null;
  readonly status: DocumentStatus;
  readonly textChars: number;
  readonly fetchedAt: Date | null;
  /** When it was linked to this notice (`notice_documents.discovered_at`). */
  readonly linkedAt: Date;
  /** Its title and file name: one naming the qualification criteria is read first. */
  readonly names?: readonly (string | null)[];
  /** Loaded only when asked for, and only for documents that pass `isUsableDocument`. */
  readonly text: string | null;
}

/** An organization's upload, as private extraction reads it. */
export interface UploadedDocument {
  readonly id: string;
  readonly origin: DocumentOrigin;
  readonly ownerOrganizationId: string | null;
  readonly uploadedByUserId: string | null;
  readonly kind: DocumentKind;
  readonly status: DocumentStatus;
  readonly filename: string | null;
  readonly fetchedAt: Date | null;
  readonly text: string | null;
}

/** A stored public requirement's key, for the keys a later phase may skip. */
export interface KeyRow {
  readonly key: string;
  readonly grounding: Grounding;
  readonly layer: ExtractionLayer;
}

/** One open focus notice and what "already read" is decided from. */
export interface ReadCandidate {
  readonly noticeId: string;
  readonly runs: readonly RunRecord[];
  readonly latestDocumentAt: Date | null;
}

export interface CandidateQuery {
  readonly now: Date;
  /** Canonical focus-group member countries. */
  readonly members: readonly string[];
  readonly limit: number;
}

export interface RunStart {
  readonly noticeId: string;
  /** The private upload a run reads; null for a notice pass. */
  readonly documentId: string | null;
  readonly ownerOrganizationId: string | null;
  readonly layers: readonly ExtractionLayer[];
  readonly createdAt: Date;
  /** `summary` for a summary-only call; never counted as the notice's latest extraction. */
  readonly purpose?: ExtractionRunPurpose | undefined;
}

export interface SummaryState {
  readonly hasSummary: boolean;
  /** Public requirement rows stored for the notice. */
  readonly requirements: number;
}

/**
 * A document "usable" for the already-read decision — the harvester's own
 * verdict (fetched, with more than a cover page of text), applied the same
 * way here and in the batch selection's SQL so the two cannot disagree.
 */
export function isUsableDocument(document: {
  readonly status: DocumentStatus;
  readonly textChars: number;
}): boolean {
  return document.status === 'fetched' && document.textChars >= MIN_USEFUL_CHARS;
}

/**
 * When the newest usable document reached the notice, or null when there is
 * none: the later of its fetch and its link, as `latestUsableDocumentArrivals`
 * reads it for the sweep. A file fetched long ago and linked today is new.
 */
export function latestUsableArrival(documents: readonly LinkedDocument[]): Date | null {
  let latest: number | null = null;
  for (const document of documents) {
    const fetched = document.fetchedAt?.getTime() ?? null;
    const at = fetched === null ? null : Math.max(fetched, document.linkedAt.getTime());
    if (at !== null && isUsableDocument(document) && (latest === null || at > latest)) {
      latest = at;
    }
  }
  return latest === null ? null : new Date(latest);
}

/**
 * Reads and writes of the extraction processors. Writes that belong together
 * (a run, its rows, the keys they reference, the summary) happen in
 * `finishRun`'s one transaction, never across a model call.
 */
export abstract class ExtractionStore {
  abstract notice(noticeId: string): Promise<ExtractionNotice | null>;
  /** `withText`: load the texts too (L3 reads them; the already-read decision does not). */
  abstract linkedDocuments(noticeId: string, withText: boolean): Promise<LinkedDocument[]>;
  /** Extraction runs of the public pass (never an upload's, never a summary call), any status. */
  abstract publicRuns(noticeId: string): Promise<RunRecord[]>;
  abstract publicKeys(noticeId: string): Promise<KeyRow[]>;
  /** Role slugs of the expert taxonomy (roles, not families). */
  abstract roleSlugs(): Promise<string[]>;
  /** The active requirement-key vocabulary, which the model is offered (`keyCatalogue`). */
  abstract keyVocabulary(): Promise<VocabularyEntry[]>;
  /** Open focus opportunities with a body, newest first, with their run history. */
  abstract readCandidates(query: CandidateQuery): Promise<ReadCandidate[]>;
  abstract upload(documentId: string): Promise<UploadedDocument | null>;
  /** Whether a successful run already read this upload at or after `since`. */
  abstract uploadReadSince(documentId: string, since: Date): Promise<boolean>;
  abstract summaryState(noticeId: string): Promise<SummaryState>;
  /** A `running` row, so a crash mid-pass still counts as an attempt and shows as stalled. */
  abstract startRun(start: RunStart): Promise<string>;
  /**
   * Books the run, and drops its spend hold (`spendHoldId`) in the same
   * transaction: the ceilings see the cost or the hold, never neither.
   */
  abstract finishRun(runId: string, write: RunWrite, spendHoldId?: string): Promise<void>;
  abstract failRun(runId: string, error: string, now: Date, spendHoldId?: string): Promise<void>;
  /** Organizations holding a cached compliance or match score for the notice. */
  abstract scoredOrganizations(noticeId: string): Promise<string[]>;
  /** Some organization asked for the notice's analysis: its model read is wanted. */
  abstract isRequested(noticeId: string): Promise<boolean>;
  /** Whether the notice body has an index entry at all. */
  abstract isIndexed(noticeId: string): Promise<boolean>;
  abstract members(organizationId: string): Promise<string[]>;
  abstract notify(
    userIds: readonly string[],
    organizationId: string,
    type: string,
    payload: JsonObject,
  ): Promise<void>;
}
