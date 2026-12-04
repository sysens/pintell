import { RequirementExtractor } from '@pintell/ai/extraction';
import type { ErrorCode } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

import { FixedClock, RecordingReporter, testContext } from '../../testing/fakes.js';
import { ScriptedClaude } from './__fixtures__/claude.js';
import { MemoryExtractionStore } from './__fixtures__/memory-extraction-store.js';
import { MemoryQuota } from './__fixtures__/memory-quota.js';
import { storedPosition } from './__fixtures__/stored-position.js';
import {
  type EarlierReading,
  ExpertSearchStore,
  type PendingSearch,
  type SearchReading,
} from './expert-search-store.js';
import type { UploadedDocument } from './extraction-store.js';
import { ReadExpertSearchHandler } from './read-expert-search.handler.js';

// The same file searched a second time by the same organization: the earlier
// reading is taken over instead of paid for again.
const now = new Date('2026-12-02T10:00:00.000Z');
const context = testContext({ queue: 'extract', name: 'read-expert-search' });
const SEARCH_ID = '0190c5a4-0000-7000-8000-0000000000e2';
const DOCUMENT_ID = '0190c5a4-0000-7000-8000-0000000000d2';
const job = { searchId: SEARCH_ID, documentId: DOCUMENT_ID, organizationId: 'org-1' };
const EARLIER: EarlierReading = {
  searchId: '0190c5a4-0000-7000-8000-0000000000e1',
  positions: [storedPosition({ scanCheck: 'confirmed' }), storedPosition({ title: 'Engineer' })],
  model: 'claude-sonnet-5-5',
};

/** One unread search and what the organization read of the same file before. */
class Searches extends ExpertSearchStore {
  finished: SearchReading | null = null;
  failed: ErrorCode | null = null;

  constructor(private readonly earlier: EarlierReading | null) {
    super();
  }

  find(): Promise<PendingSearch | null> {
    return Promise.resolve({
      id: SEARCH_ID,
      organizationId: 'org-1',
      documentId: DOCUMENT_ID,
      readAt: null,
    });
  }

  earlierReading(): Promise<EarlierReading | null> {
    return Promise.resolve(this.earlier);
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

function upload(overrides: Partial<UploadedDocument> = {}): UploadedDocument {
  return {
    id: DOCUMENT_ID,
    origin: 'uploaded',
    ownerOrganizationId: 'org-1',
    uploadedByUserId: 'user-1',
    kind: 'tor',
    status: 'fetched',
    filename: 'RFP.pdf',
    fetchedAt: new Date('2026-12-02T09:59:00.000Z'),
    text: 'Section 2. Data Sheet. Key Experts. Position K-1: Team Leader [30] '.repeat(8),
    ...overrides,
  };
}

function setup(earlier: EarlierReading | null, document: UploadedDocument = upload()) {
  const store = new MemoryExtractionStore();
  store.uploads.set(DOCUMENT_ID, document);
  const searches = new Searches(earlier);
  const claude = new ScriptedClaude();
  // A budget that is spent: a reading would be refused.
  const quota = new MemoryQuota(10);
  const handler = new ReadExpertSearchHandler(
    searches,
    store,
    new FixedClock(now),
    new RequirementExtractor(claude),
    quota,
    new RecordingReporter(),
    { check: () => Promise.resolve(null) },
  );
  return { handler, searches, claude, quota };
}

describe('ReadExpertSearchHandler, for a file the organization searched before', () => {
  it('takes over the earlier reading: no request, no charge, even on a spent budget', async () => {
    const { handler, searches, claude, quota } = setup(EARLIER);
    await expect(handler.handle(job, context)).resolves.toEqual({
      status: 'reused',
      from: EARLIER.searchId,
      positions: 2,
    });
    expect(searches.finished).toEqual({
      positions: EARLIER.positions,
      model: 'claude-sonnet-5-5',
      inputTokens: 0,
      outputTokens: 0,
      groupWeights: null,
    });
    expect(searches.failed).toBeNull();
    expect(claude.requests).toEqual([]);
    expect(quota.settled).toEqual([]);
  });

  it('keeps the weights its own Data Sheet gives the sub-criteria experts are scored on', async () => {
    const dataSheet =
      '1) General qualifications (education and experience): 20% 2) Adequacy for the Assignment (similar assignments): 70% 3) Relevant experience in the region (language): 10% ';
    const { handler, searches } = setup(EARLIER, upload({ text: `${dataSheet}${upload().text}` }));
    await handler.handle(job, context);
    expect(searches.finished?.groupWeights).toEqual({ general: 20, adequacy: 70, region: 10 });
  });

  it('still says the budget is spent when there is no earlier reading', async () => {
    const { handler, searches } = setup(null);
    await expect(handler.handle(job, context)).resolves.toMatchObject({ code: 'quota_exhausted' });
    expect(searches.failed).toBe('quota_exhausted');
  });

  it("takes nothing over for a document that is not the organization's own", async () => {
    const { handler, searches } = setup(EARLIER, upload({ ownerOrganizationId: 'org-2' }));
    await handler.handle(job, context);
    expect(searches.failed).toBe('unsupported_document');
    expect(searches.finished).toBeNull();
  });
});
