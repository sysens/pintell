import { RequirementExtractor } from '@pintell/ai/extraction';
import type { ErrorCode, ScanCheck } from '@pintell/contracts';
import { UnrecoverableError } from 'bullmq';
import { describe, expect, it } from 'vitest';

import { FixedClock, RecordingReporter, testContext } from '../../testing/fakes.js';
import { answer, ScriptedClaude, userText } from './__fixtures__/claude.js';
import { MemoryExtractionStore } from './__fixtures__/memory-extraction-store.js';
import { MemoryQuota } from './__fixtures__/memory-quota.js';
import {
  ExpertSearchStore,
  type PendingSearch,
  type SearchReading,
} from './expert-search-store.js';
import type { UploadedDocument } from './extraction-store.js';
import { ReadExpertSearchHandler } from './read-expert-search.handler.js';
import type { QuoteChecks } from './scan-quote-check.js';

const now = new Date('2026-11-14T10:00:00.000Z');
const context = testContext({ queue: 'extract', name: 'read-expert-search' });
const SEARCH_ID = '0190c5a4-0000-7000-8000-0000000000e1';
const DOCUMENT_ID = '0190c5a4-0000-7000-8000-0000000000d1';
const QUOTE = 'Position K-1: Team Leader/Engineer’s Representative [30]';
const TEXT = `Section 2. Data Sheet. 21.1 Key Experts’ qualifications. ${QUOTE} `.repeat(6);

/** One search; records how its reading ended. */
class MemorySearches extends ExpertSearchStore {
  finished: SearchReading | null = null;
  failed: ErrorCode | null = null;

  constructor(private readonly search: PendingSearch | null) {
    super();
  }

  /** The organization never searched the same file before (see read-expert-search.reuse.test.ts). */
  earlierReading(): Promise<null> {
    return Promise.resolve(null);
  }

  find(): Promise<PendingSearch | null> {
    const readAt = this.finished !== null || this.failed !== null ? now : null;
    return Promise.resolve(
      this.search === null ? null : { ...this.search, readAt: this.search.readAt ?? readAt },
    );
  }

  finish(_searchId: string, reading: SearchReading): Promise<void> {
    this.finished = reading;
    return Promise.resolve();
  }

  fail(_searchId: string, code: ErrorCode): Promise<void> {
    this.failed = code;
    return Promise.resolve();
  }
}

function position(overrides: Record<string, string | number | boolean | null> = {}) {
  return {
    evidenceQuote: QUOTE,
    title: 'Team Leader/Engineer’s Representative',
    roleSlug: null,
    count: 1,
    isMandatory: true,
    minimumQualifications: null,
    personMonths: null,
    assessment: null,
    code: 'K-1',
    staffGroup: '',
    isKeyExpert: 'yes',
    expertOrigin: 'not_stated',
    isTeamLeader: true,
    maxPoints: 30,
    education: '',
    generalExperienceYears: 0,
    specificExperienceYears: 0,
    specificExperience: '',
    similarAssignments: 0,
    similarAssignmentYears: 0,
    languageRequirements: '',
    ...overrides,
  };
}

function upload(overrides: Partial<UploadedDocument> = {}): UploadedDocument {
  return {
    id: DOCUMENT_ID,
    origin: 'uploaded',
    ownerOrganizationId: 'org-1',
    uploadedByUserId: 'user-1',
    kind: 'tor',
    status: 'fetched',
    filename: 'RFP.pdf',
    fetchedAt: new Date('2026-11-14T09:59:00.000Z'),
    text: TEXT,
    ...overrides,
  };
}

const pending: PendingSearch = {
  id: SEARCH_ID,
  organizationId: 'org-1',
  documentId: DOCUMENT_ID,
  readAt: null,
};

function setup(
  claude: ScriptedClaude | null,
  options: {
    search?: PendingSearch | null;
    document?: UploadedDocument | null;
    quota?: MemoryQuota;
    /** What the second reading of a scan answers; null (no scan) unless a test says. */
    scanCheck?: (quotes: readonly string[]) => QuoteChecks | null;
  } = {},
) {
  const store = new MemoryExtractionStore();
  const document = options.document === undefined ? upload() : options.document;
  if (document !== null) {
    store.uploads.set(DOCUMENT_ID, document);
  }
  const searches = new MemorySearches(options.search === undefined ? pending : options.search);
  const quota = options.quota ?? new MemoryQuota(1_000_000);
  const reporter = new RecordingReporter();
  const handler = new ReadExpertSearchHandler(
    searches,
    store,
    new FixedClock(now),
    claude === null ? null : new RequirementExtractor(claude),
    quota,
    reporter,
    { check: (_target, quotes) => Promise.resolve(options.scanCheck?.(quotes) ?? null) },
  );
  return { handler, store, searches, quota, reporter };
}

/** A second reading that gives each quote the verdict at its place. */
function secondReading(...checks: ScanCheck[]) {
  return (quotes: readonly string[]): QuoteChecks => {
    expect(quotes).toHaveLength(checks.length);
    return { checks, pagesRead: 1, inputTokens: 1700, outputTokens: 900, costUsd: 0.03 };
  };
}

const job = { searchId: SEARCH_ID, documentId: DOCUMENT_ID, organizationId: 'org-1' };

describe('ReadExpertSearchHandler', () => {
  it('reads the document for its positions alone and keeps them on the search', async () => {
    const claude = new ScriptedClaude(
      answer({
        expertPositions: [
          position(),
          position({ title: 'Ghost Engineer', evidenceQuote: 'A sentence the document lacks.' }),
        ],
      }),
    );
    const { handler, searches, store, quota } = setup(claude);
    const result = await handler.handle(job, context);
    expect(result).toMatchObject({ status: 'ok', positions: 2, verified: 1 });
    expect(claude.requests).toHaveLength(1);
    expect(userText(claude.requests[0])).toContain('Only the expert positions are wanted');
    expect(Object.keys(claude.requests[0]?.output_config?.format?.schema.properties ?? {})).toEqual(
      ['expertPositions', 'extractionConfidence'],
    );
    expect(searches.finished?.positions).toEqual([
      expect.objectContaining({
        title: 'Team Leader/Engineer’s Representative',
        code: 'K-1',
        isKeyExpert: true,
        isTeamLeader: true,
        maxPoints: 30,
        education: null,
        grounding: 'verified',
        evidenceQuote: QUOTE,
      }),
      // Kept as read, marked: the search shows only what the document says.
      expect.objectContaining({ title: 'Ghost Engineer', grounding: 'not_found' }),
    ]);
    // Billed to the organization, cached tokens included; nothing is written to a tender.
    expect(searches.finished).toMatchObject({ inputTokens: 1450, outputTokens: 200 });
    expect(quota.settled).toEqual([expect.objectContaining({ spent: 1650 })]);
    expect(store.runs).toEqual([]);
    expect(store.notifications).toEqual([]);
  });

  it('neither pays nor writes again when the job is retried after the reading', async () => {
    const claude = new ScriptedClaude(answer({ expertPositions: [position()] }));
    const { handler } = setup(claude);
    await handler.handle(job, context);
    await expect(handler.handle(job, context)).resolves.toEqual({ skipped: 'already_read' });
    expect(claude.requests).toHaveLength(1);
  });

  it('refuses a job that names another organization or another document, without retries', async () => {
    const { handler } = setup(null);
    await expect(handler.handle({ ...job, organizationId: 'org-2' }, context)).rejects.toThrow(
      UnrecoverableError,
    );
    await expect(
      handler.handle({ ...job, documentId: '0190c5a4-0000-7000-8000-0000000000d2' }, context),
    ).rejects.toThrow(UnrecoverableError);
  });

  it('fails the search, without a request, when the document gave no text to read', async () => {
    const claude = new ScriptedClaude();
    const { handler, searches } = setup(claude, { document: upload({ text: 'Cover page.' }) });
    await expect(handler.handle(job, context)).resolves.toMatchObject({
      status: 'failed',
      code: 'unsupported_document',
      refusal: 'too_short',
    });
    expect(searches.failed).toBe('unsupported_document');
    expect(claude.requests).toEqual([]);
  });

  it("never reads another organization's document", async () => {
    const claude = new ScriptedClaude();
    const { handler, searches } = setup(claude, {
      document: upload({ ownerOrganizationId: 'org-2' }),
    });
    await handler.handle(job, context);
    expect(searches.failed).toBe('unsupported_document');
    expect(claude.requests).toEqual([]);
  });

  it('says the monthly budget is used up before asking the model anything', async () => {
    const claude = new ScriptedClaude();
    const { handler, searches } = setup(claude, { quota: new MemoryQuota(10) });
    await expect(handler.handle(job, context)).resolves.toMatchObject({ code: 'quota_exhausted' });
    expect(searches.failed).toBe('quota_exhausted');
    expect(claude.requests).toEqual([]);
  });

  it('says the service is unavailable without a model, and skips a search that is gone', async () => {
    const without = setup(null);
    await without.handler.handle(job, context);
    expect(without.searches.failed).toBe('service_unavailable');
    const gone = setup(new ScriptedClaude(), { search: null });
    await expect(gone.handler.handle(job, context)).resolves.toEqual({ skipped: 'missing' });
  });

  it('marks the quotes of a scan with what a second reading of their pages says', async () => {
    const claude = new ScriptedClaude(
      answer({
        expertPositions: [
          position(),
          position({ title: 'Ghost Engineer', evidenceQuote: 'A sentence the document lacks.' }),
        ],
      }),
    );
    // Only the quote that will be shown is read a second time.
    const { handler, searches } = setup(claude, { scanCheck: secondReading('differs') });
    const result = await handler.handle(job, context);
    expect(result).toMatchObject({
      verified: 1,
      scanCheck: { pagesRead: 1, confirmed: 0, differs: 1 },
    });
    expect(searches.finished?.positions.map((stored) => stored.scanCheck)).toEqual([
      'differs',
      undefined,
    ]);
    // What the second reading used is part of what the search cost.
    expect(searches.finished).toMatchObject({ inputTokens: 1450 + 1700, outputTokens: 200 + 900 });
  });

  it('keeps the reading when the second reading breaks, and reports the break', async () => {
    const claude = new ScriptedClaude(answer({ expertPositions: [position()] }));
    const { handler, searches, reporter } = setup(claude, {
      scanCheck: () => {
        throw new Error('the page could not be cut out');
      },
    });
    await expect(handler.handle(job, context)).resolves.toMatchObject({
      status: 'ok',
      verified: 1,
    });
    expect(searches.finished?.positions[0]?.scanCheck).toBeUndefined();
    expect(reporter.errors[0]?.tags).toEqual({ check: 'scan-quote', searchId: SEARCH_ID });
  });
});
