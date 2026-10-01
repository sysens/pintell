import { RequirementExtractor } from '@pintell/ai/extraction';
import { UnrecoverableError } from 'bullmq';
import { describe, expect, it } from 'vitest';

import {
  FixedClock,
  RecordingJobProducer,
  RecordingReporter,
  testContext,
} from '../../testing/fakes.js';
import {
  answer,
  NOTICE_BODY,
  requirementRow,
  ScriptedClaude,
  userText,
} from './__fixtures__/claude.js';
import { MemoryExtractionStore } from './__fixtures__/memory-extraction-store.js';
import { ExtractUploadHandler } from './extract-upload.handler.js';
import type { UploadedDocument } from './extraction-store.js';
import { FollowUpQueue } from './follow-ups.js';
import { type QuotaReservation, UploadQuota } from './upload-quota.js';

/** A budget of `remaining` tokens; records what was settled and released. */
class MemoryQuota extends UploadQuota {
  readonly settled: { reserved: number; spent: number }[] = [];
  readonly released: number[] = [];

  constructor(private remaining: number) {
    super();
  }

  reserve(organizationId: string, tokens: number): Promise<QuotaReservation | null> {
    if (tokens > this.remaining) {
      return Promise.resolve(null);
    }
    this.remaining -= tokens;
    return Promise.resolve({ organizationId, period: '2026-09', tokens });
  }

  settle(reservation: QuotaReservation, input: number, output: number): Promise<void> {
    this.settled.push({ reserved: reservation.tokens, spent: input + output });
    return Promise.resolve();
  }

  release(reservation: QuotaReservation): Promise<void> {
    this.released.push(reservation.tokens);
    return Promise.resolve();
  }
}

const now = new Date('2026-09-24T08:00:00.000Z');
const context = testContext({ queue: 'extract', name: 'extract-upload' });
const DOCUMENT_ID = '0190c5a4-0000-7000-8000-00000000000a';
const QUOTE = 'The Consultant shall have a minimum of 7 years of experience in bridge design.';
const TEXT = `Terms of Reference. ${QUOTE} `.repeat(6);

function upload(overrides: Partial<UploadedDocument> = {}): UploadedDocument {
  return {
    id: DOCUMENT_ID,
    origin: 'uploaded',
    ownerOrganizationId: 'org-1',
    uploadedByUserId: 'user-1',
    kind: 'tor',
    status: 'fetched',
    filename: 'tor.docx',
    fetchedAt: new Date('2026-09-24T07:59:00.000Z'),
    text: TEXT,
    ...overrides,
  };
}

function setup(
  claude: ScriptedClaude | null,
  document: UploadedDocument = upload(),
  quota = new MemoryQuota(1_000_000),
) {
  const store = new MemoryExtractionStore();
  store.notices.set('OP-1', {
    id: 'OP-1',
    noticeType: 'Request for Expression of Interest',
    noticeDate: '2026-09-01',
    bodyHtml: NOTICE_BODY,
    deadlineAt: null,
  });
  store.uploads.set(DOCUMENT_ID, document);
  store.memberships.set('org-1', ['user-1', 'user-2']);
  store.keys.push({
    noticeId: 'OP-1',
    owner: null,
    documentId: null,
    key: 'annual_turnover_avg',
    grounding: 'verified',
    layer: 'L1',
  });
  store.keys.push({
    noticeId: 'OP-1',
    owner: null,
    documentId: null,
    key: 'bid_security',
    grounding: 'verified',
    layer: 'L2',
  });
  const jobs = new RecordingJobProducer();
  const handler = new ExtractUploadHandler(
    store,
    jobs,
    new FollowUpQueue(new RecordingReporter()),
    new FixedClock(now),
    claude === null ? null : new RequirementExtractor(claude),
    quota,
    new RecordingReporter(),
  );
  return { store, jobs, handler, quota };
}

const job = { documentId: DOCUMENT_ID, organizationId: 'org-1', noticeId: 'OP-1' };

describe('ExtractUploadHandler', () => {
  it('refuses a job naming another organization, without retries', async () => {
    const { handler } = setup(null);
    await expect(handler.handle({ ...job, organizationId: 'org-2' }, context)).rejects.toThrow(
      UnrecoverableError,
    );
  });

  it('reads only the upload, seeded with the public keys, and keeps its rows private', async () => {
    const claude = new ScriptedClaude(
      answer({
        requirements: [
          requirementRow('general_experience_years', QUOTE, {
            expression: {
              kind: 'scalar',
              key: 'general_experience_years',
              op: '>=',
              value: 7,
              unit: 'years',
            },
          }),
        ],
      }),
    );
    const { handler, store, jobs } = setup(claude);
    const result = await handler.handle(job, context);
    expect(result).toMatchObject({ status: 'ok', layers: 'L3', verified: 1 });
    expect(claude.requests).toHaveLength(1);
    // A model-read key is not paid for twice; a rule-read one is asked again —
    // the document's version of it carries what the notice leaves out.
    expect(userText(claude.requests[0])).toContain('bid_security');
    expect(userText(claude.requests[0])).not.toContain('annual_turnover_avg');
    const [run] = store.runs;
    expect(run?.start).toMatchObject({ documentId: DOCUMENT_ID, ownerOrganizationId: 'org-1' });
    expect(run?.write?.scope).toEqual({
      kind: 'private',
      ownerOrganizationId: 'org-1',
      documentId: DOCUMENT_ID,
    });
    expect(run?.write?.summary).toBeNull();
    expect(store.keys.filter((row) => row.owner === 'org-1')).toHaveLength(1);
    expect(store.notifications).toEqual([
      {
        userIds: ['user-1', 'user-2'],
        organizationId: 'org-1',
        type: 'document_ready',
        payload: {
          documentId: DOCUMENT_ID,
          noticeId: 'OP-1',
          filename: 'tor.docx',
          requirementsFound: 1,
        },
      },
    ]);
    expect(jobs.named('recompute-scores')[0]?.inputs).toEqual([{ organizationId: 'org-1' }]);
  });

  it('does not pay or notify twice when the job is retried after the rows were written', async () => {
    const claude = new ScriptedClaude(answer());
    const { handler, store } = setup(claude);
    await handler.handle(job, context);
    await expect(handler.handle(job, context)).resolves.toEqual({ skipped: 'already_extracted' });
    expect(claude.requests).toHaveLength(1);
    expect(store.notifications).toHaveLength(1);
  });

  it('tells the members when the upload has nothing readable, without a run', async () => {
    const { handler, store } = setup(new ScriptedClaude(), upload({ text: 'Cover page.' }));
    await expect(handler.handle(job, context)).resolves.toEqual({
      status: 'refused',
      refusal: 'too_short',
    });
    expect(store.runs).toEqual([]);
    expect(store.notifications[0]).toMatchObject({
      type: 'document_failed',
      payload: { code: 'unsupported_document' },
    });
  });

  it('records a failed run and says the service is unavailable without a model', async () => {
    const { handler, store } = setup(null);
    const result = await handler.handle(job, context);
    expect(result).toMatchObject({ status: 'failed' });
    expect(store.runs[0]?.status).toBe('failed');
    expect(store.notifications[0]).toMatchObject({
      type: 'document_failed',
      payload: { code: 'service_unavailable' },
    });
  });

  it('charges the read to the organization: reserve the worst case, settle the real spend', async () => {
    const { handler, quota } = setup(new ScriptedClaude(answer()));
    await handler.handle(job, context);
    expect(quota.settled).toHaveLength(1);
    expect(quota.settled[0]?.spent).toBeLessThanOrEqual(quota.settled[0]?.reserved ?? 0);
    // The cached prompt counts too: 1000 uncached + 400 read + 50 written + 200 out.
    expect(quota.settled[0]?.spent).toBe(1650);
    expect(quota.released).toEqual([]);
  });

  it('does not call the model when the monthly budget cannot hold the read', async () => {
    const claude = new ScriptedClaude(answer());
    const { handler, store } = setup(claude, upload(), new MemoryQuota(10));
    await expect(handler.handle(job, context)).resolves.toEqual({ status: 'quota_exhausted' });
    expect(claude.requests).toEqual([]);
    expect(store.runs).toEqual([]);
    expect(store.notifications[0]).toMatchObject({
      type: 'document_failed',
      payload: { code: 'quota_exhausted' },
    });
  });

  it('notifies the uploader alone while the membership is not mirrored yet', async () => {
    const { handler, store } = setup(new ScriptedClaude(answer()));
    store.memberships.delete('org-1');
    await handler.handle(job, context);
    expect(store.notifications[0]?.userIds).toEqual(['user-1']);
  });
});
