import type { CallMeta } from '@pintell/ai';
import type { PageBatch, ScanTranscription, TranscribeOptions } from '@pintell/ai/transcription';
import { type ErrorCode, TRANSCRIPTION_QUEUED_PREFIX } from '@pintell/contracts';

import { ExpertSearchStore, type PendingSearch } from '../expert-search-store.js';
import {
  type EarlierTranscription,
  ScanStore,
  type ScanText,
  type StoredScan,
  type TranscribedScan,
} from '../scan-store.js';

export const SCAN_ORG = 'org_acme';
export const SCAN_DOCUMENT = '0190c5a4-0000-7000-8000-0000000000d1';

/** One scan; records the text it was given or the reason it was left without one. */
export class MemoryScans extends ScanStore {
  saved: ScanText | null = null;
  failed: string | null = null;
  /** When a failed public scan may be queued again. */
  retryAt: Date | null = null;
  /** What `transcribed` answers: the scan's text once it has one. */
  text: TranscribedScan | null = null;
  /** What `earlierTranscription` answers: the organization's earlier transcription of the same file. */
  earlier: EarlierTranscription | null = null;

  constructor(private readonly scan: StoredScan | null) {
    super();
  }

  transcribed(): Promise<TranscribedScan | null> {
    return Promise.resolve(this.text);
  }

  earlierTranscription(): Promise<EarlierTranscription | null> {
    return Promise.resolve(this.earlier);
  }

  find(): Promise<StoredScan | null> {
    return Promise.resolve(this.scan);
  }

  saveText(_id: string, text: ScanText): Promise<void> {
    this.saved = text;
    return Promise.resolve();
  }

  fail(_id: string, reason: string, _now: Date, retryAt: Date | null = null): Promise<void> {
    this.failed = reason;
    this.retryAt = retryAt;
    return Promise.resolve();
  }
}

/** Records the code a search was failed with. */
export class FailedSearches extends ExpertSearchStore {
  failed: ErrorCode | null = null;

  find(): Promise<PendingSearch | null> {
    return Promise.resolve(null);
  }

  earlierReading(): Promise<null> {
    return Promise.resolve(null);
  }

  finish(): Promise<void> {
    return Promise.resolve();
  }

  fail(_searchId: string, code: ErrorCode): Promise<void> {
    this.failed = code;
    return Promise.resolve();
  }
}

/** An organization's two-page scan, queued for transcription. */
export function storedScan(overrides: Partial<StoredScan> = {}): StoredScan {
  return {
    id: SCAN_DOCUMENT,
    origin: 'uploaded',
    ownerOrganizationId: SCAN_ORG,
    uploadedByUserId: 'user_1',
    status: 'no_text',
    format: 'pdf',
    pageCount: 2,
    storageKey: `uploads/${SCAN_ORG}/${SCAN_DOCUMENT}`,
    filename: 'tor-scan.pdf',
    lastError: `${TRANSCRIPTION_QUEUED_PREFIX}a scan of 2 pages`,
    ...overrides,
  };
}

/** A transcriber that answers from a script and records the batches it was given. */
export class ScriptedTranscriber {
  readonly batches: PageBatch[][] = [];
  /** Who each transcription was logged for (`TranscribeOptions.feature`). */
  readonly features: TranscribeOptions['feature'][] = [];

  constructor(private readonly reply: ScanTranscription | Error) {}

  transcribe(
    batches: readonly PageBatch[],
    options: TranscribeOptions = {},
  ): Promise<ScanTranscription> {
    this.batches.push([...batches]);
    this.features.push(options.feature);
    return this.reply instanceof Error ? Promise.reject(this.reply) : Promise.resolve(this.reply);
  }
}

/** One answered call: 3,300 prompt tokens in all, 2,500 out. */
export const SCAN_CALL: CallMeta = {
  model: 'claude-opus-5',
  promptVersion: 'transcribe-v1',
  stopReason: 'end_turn',
  usage: {
    inputTokens: 3000,
    outputTokens: 2500,
    cacheReadInputTokens: 0,
    cacheCreationInputTokens: 300,
  },
  costUsd: 0.08,
  durationMs: 1200,
  fallbackUsed: false,
};

/** Both pages of `storedScan` transcribed by one call. */
export function scanTranscription(overrides: Partial<ScanTranscription> = {}): ScanTranscription {
  return {
    pages: [
      { page: 1, text: 'Terms of Reference', illegibleMarks: 0 },
      { page: 2, text: 'Team Leader: 15 years', illegibleMarks: 0 },
    ],
    missingPages: [],
    calls: [SCAN_CALL],
    failure: null,
    ...overrides,
  };
}
