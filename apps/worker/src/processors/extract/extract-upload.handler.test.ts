import { RequirementExtractor } from '@pintell/ai/extraction';
import { canonical } from '@pintell/domain/text';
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
  askedOf,
  NOTICE_BODY,
  PARTS,
  requirementRow,
  ScriptedClaude,
  userText,
} from './__fixtures__/claude.js';
import { MemoryExtractionStore } from './__fixtures__/memory-extraction-store.js';
import { MemoryQuota } from './__fixtures__/memory-quota.js';
import { ExtractUploadHandler } from './extract-upload.handler.js';
import type { UploadedDocument } from './extraction-store.js';
import { FollowUpQueue } from './follow-ups.js';
import type { QuoteChecks } from './scan-quote-check.js';
import { uploadReservationTokens } from './upload-quota.js';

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
  /** What the second reading of a scan answers; none (no scan) unless a test says. */
  scanCheck?: (quotes: readonly string[]) => QuoteChecks | null,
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
    { check: (_target, quotes) => Promise.resolve(scanCheck?.(quotes) ?? null) },
  );
  return { store, jobs, handler, quota };
}

const job = { documentId: DOCUMENT_ID, organizationId: 'org-1', noticeId: 'OP-1' };

/** What `QUOTE` states, as the reading returns it: the figure the quote check holds it to. */
const SEVEN_YEARS = {
  kind: 'scalar',
  key: 'general_experience_years',
  op: '>=',
  value: 7,
  unit: 'years',
} as const;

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
    // The upload is read for everything: the three parts of the answer, over the one text.
    expect(claude.readings).toBe(1);
    expect(claude.requests.map((request) => askedOf(request)[0])).toEqual([
      'requirements',
      'expertPositions',
      'evaluationCriteria',
    ]);
    // A model-read key is not paid for twice; a rule-read one is asked again —
    // the document's version of it carries what the notice leaves out.
    expect(userText(claude.requests[0])).toContain('bid_security');
    expect(userText(claude.requests[0])).not.toContain('annual_turnover_avg');
    // Only the request that returns requirements is told which are already read.
    expect(userText(claude.requests[1])).not.toContain('bid_security');
    // An upload keeps no scope summary, so no request pays for one.
    expect(claude.requests.flatMap(askedOf)).not.toContain('scopeSummary');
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
    expect(claude.readings).toBe(1);
    expect(claude.requests).toHaveLength(PARTS);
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
    // The cached prompt counts too: 1000 uncached + 400 read + 50 written + 200 out,
    // for each of the three requests the upload was read by.
    expect(quota.settled[0]?.spent).toBe(PARTS * 1650);
    // What was held is what three requests over the text may bill at most.
    expect(quota.settled[0]?.reserved).toBe(uploadReservationTokens(canonical(TEXT), PARTS));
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

  it('stores the rows of a scan with what a second reading of their pages says', async () => {
    const claude = new ScriptedClaude(
      answer({
        requirements: [
          requirementRow('general_experience_years', QUOTE, { expression: SEVEN_YEARS }),
          requirementRow('similar_projects_count', 'A sentence the upload lacks.'),
        ],
      }),
    );
    const seen: string[][] = [];
    const { handler, store } = setup(claude, upload(), undefined, (quotes) => {
      seen.push([...quotes]);
      return {
        checks: ['differs'],
        pagesRead: 1,
        inputTokens: 1700,
        outputTokens: 900,
        costUsd: 0.03,
      };
    });
    await expect(handler.handle(job, context)).resolves.toMatchObject({ status: 'ok' });
    // Only the quote that is shown is read again; the other is withheld anyway.
    expect(seen).toEqual([[QUOTE]]);
    const write = store.runs[0]?.write;
    expect(write?.rows.requirements.map((row) => [row.grounding, row.scanCheck])).toEqual([
      ['verified', 'differs'],
      ['not_found', undefined],
    ]);
    expect(write?.run.stats.scanCheck).toEqual({
      pagesRead: 1,
      confirmed: 0,
      differs: 1,
      unchecked: 0,
      costUsd: 0.03,
    });
  });

  it('stores the rows of any other upload without a verdict', async () => {
    const claude = new ScriptedClaude(
      answer({
        requirements: [
          requirementRow('general_experience_years', QUOTE, { expression: SEVEN_YEARS }),
        ],
      }),
    );
    const { handler, store } = setup(claude);
    await handler.handle(job, context);
    const write = store.runs[0]?.write;
    expect(write?.rows.requirements[0]?.scanCheck).toBeUndefined();
    expect(write?.run.stats.scanCheck).toBeUndefined();
  });
});
