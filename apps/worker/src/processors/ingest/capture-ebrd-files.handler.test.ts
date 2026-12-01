import type { ClaudeClient } from '@pintell/ai';
import type { EceppAccessedExercise, EceppSection } from '@pintell/sources/ebrd';
import { describe, expect, it } from 'vitest';

import {
  FixedClock,
  MemoryLeaseStore,
  RecordingJobProducer,
  testContext,
  testSettings,
} from '../../testing/fakes.js';
import {
  eceppDetail,
  LinkedDocumentContent,
  MemoryCapturedLinks,
  MemoryCapturedRows,
  MemoryEbrdFileChecks,
  MemoryEbrdFilesStore,
  ScriptedExercises,
} from '../../testing/fakes-ebrd-files.js';
import { fakeUpstreams } from '../../testing/fakes-ingest.js';
import {
  acceptingObjects,
  MemoryMirroredProjects,
  MemoryPageLinks,
  MemorySourceProjects,
} from '../../testing/fakes-listing.js';
import { CaptureEbrdFilesHandler } from './capture-ebrd-files.handler.js';
import { CapturedFiles } from './captured-files.js';
import type { EbrdOpenNotice } from './ebrd-files-store.js';
import { ListingExtras } from './listing-extras.js';
import { syncLease } from './sync-session.js';

const NOW = new Date('2026-12-01T14:26:00.000Z');
const NOTICE = 'EBRD-41178046';
const KEY = (fileId: string): string => `ebrd:${NOTICE}:${fileId}`;
const EXERCISE: EceppAccessedExercise = { eceppId: '41177772', exerciseId: '47176542', name: '' };
/** A model is configured; the capture itself never calls it. */
const MODEL: ClaudeClient = { send: () => Promise.reject(new Error('no model call expected')) };

const file = (fileId: string, fileName: string) => ({
  fileName,
  url: `https://ecepp.test/download?f=${fileId}`,
  question: '',
  fileId,
});

/** The exercise as ECEPP offers it: two sections compliance reads, one it only names. */
function sections(qualification: string, requirements: string): EceppSection[] {
  return [
    { pageId: 1, label: '2. Instructions to Bidders', files: [file('2001:0', 'ITB.pdf')] },
    {
      pageId: 3,
      label: '4. Eligibility and Qualification Criteria',
      files: [file('4117:0', qualification)],
    },
    { pageId: 5, label: '6. Requirements', files: [file('6001:0', requirements)] },
  ];
}

interface Setup {
  readonly open?: readonly EbrdOpenNotice[];
  readonly reader?: ScriptedExercises | null;
  readonly enabled?: boolean;
  readonly fetchDetail?: (displayId: string) => Promise<ReturnType<typeof eceppDetail>>;
}

function setup(options: Setup = {}) {
  const clock = new FixedClock(NOW);
  const rows = new MemoryCapturedRows();
  const links = new MemoryCapturedLinks(rows);
  const content = new LinkedDocumentContent(rows);
  const jobs = new RecordingJobProducer();
  const checks = new MemoryEbrdFileChecks();
  const leases = new MemoryLeaseStore();
  const settings = testSettings({ ebrdFiles: options.enabled ?? true, mirror: 'write' });
  const reader =
    options.reader === undefined
      ? new ScriptedExercises(
          [EXERCISE],
          new Map([[EXERCISE.exerciseId, sections('IV - E&Q_Rev01.docx', 'VI - Req_Rev02.docx')]]),
        )
      : options.reader;
  const handler = new CaptureEbrdFilesHandler(
    fakeUpstreams({
      ebrdExercises: reader,
      ebrd: {
        fetchListing: () => Promise.reject(new Error('not asked')),
        fetchDetail: options.fetchDetail ?? (() => Promise.reject(new Error('not asked'))),
        noticeUrl: (id) => `https://ecepp.test/${id}`,
      },
    }),
    new MemoryEbrdFilesStore(rows, options.open ?? [{ id: NOTICE, eceppId: EXERCISE.eceppId }]),
    checks,
    new CapturedFiles(links, content, acceptingObjects, clock),
    links,
    new ListingExtras(
      links,
      new MemoryPageLinks(),
      content,
      new MemorySourceProjects(),
      new MemoryMirroredProjects(),
      jobs,
      settings,
      MODEL,
    ),
    clock,
    settings,
    leases,
  );
  const run = (noticeIds?: readonly string[]) =>
    handler.handle(
      { trigger: 'schedule', ...(noticeIds === undefined ? {} : { noticeIds: [...noticeIds] }) },
      testContext({ name: 'capture-ebrd-files' }),
    );
  return { run, rows, reader, jobs, checks, leases, content };
}

describe('CaptureEbrdFilesHandler', () => {
  it('links files it already holds without downloading them, and has the notice read', async () => {
    const { run, rows, reader, jobs, checks } = setup();
    // Captured by the EBRD sync, then unlinked by the mirror.
    rows.hold(KEY('4117:0'), 'IV - E&Q_Rev01.docx');
    rows.hold(KEY('6001:0'), 'VI - Req_Rev02.docx');

    const result = await run();

    expect(reader?.downloads).toEqual([]);
    expect(rows.linkedKeys(NOTICE)).toEqual([KEY('4117:0'), KEY('6001:0')]);
    expect(result).toMatchObject({ due: 1, read: 1, filesUnchanged: 2, filesCaptured: 0 });
    expect(result).toMatchObject({ linked: 2, unlinked: 0 });
    // Held since October: new to the notice by their link time, read without force.
    expect(jobs.named('extract-notice')[0]?.inputs).toEqual([
      { noticeId: NOTICE, layers: ['L1', 'L2', 'L3'], reason: 'new_document' },
    ]);
    expect(checks.checks.get(NOTICE)).toEqual(NOW);
  });

  it('downloads a replaced file, and unlinks one the exercise no longer offers', async () => {
    const { run, rows, reader, jobs } = setup();
    rows.hold(KEY('4117:0'), 'IV - E&Q_Rev00.docx', NOTICE);
    rows.hold(KEY('5000:0'), 'Withdrawn annex.docx', NOTICE);

    const result = await run();

    expect(reader?.downloads).toEqual([
      'https://ecepp.test/download?f=4117:0',
      'https://ecepp.test/download?f=6001:0',
    ]);
    expect(rows.linkedKeys(NOTICE)).toEqual([KEY('4117:0'), KEY('6001:0')]);
    expect(rows.documents.get(KEY('4117:0'))?.version).toBe('IV - E&Q_Rev01.docx');
    expect(result).toMatchObject({ filesCaptured: 2, linked: 1, unlinked: 1 });
    // A download makes L3 unread by itself; it is read once, unforced, with every linked file.
    const reads = jobs.named('extract-notice').flatMap((call) => call.inputs);
    expect(reads).toEqual([
      { noticeId: NOTICE, layers: ['L1', 'L2', 'L3'], reason: 'new_document' },
    ]);
  });

  it('hands on what it linked before a run breaks', async () => {
    const second = { eceppId: '42000000', exerciseId: '52000000', name: '' };
    const reader = new ScriptedExercises(
      [EXERCISE, second],
      new Map([[EXERCISE.exerciseId, sections('IV.docx', 'VI.docx')]]),
    );
    reader.broken.add(second.exerciseId);
    const { run, rows, jobs } = setup({
      reader,
      open: [
        { id: NOTICE, eceppId: EXERCISE.eceppId },
        { id: 'EBRD-42000123', eceppId: second.eceppId },
      ],
    });
    rows.hold(KEY('4117:0'), 'IV.docx');

    await expect(run()).rejects.toThrow('section parser broke');
    expect(rows.linkedKeys(NOTICE)).toEqual([KEY('4117:0'), KEY('6001:0')]);
    expect(jobs.named('extract-notice')).toHaveLength(1);
  });

  it('changes nothing and queues no reading when the exercise is as held', async () => {
    const { run, rows, jobs } = setup();
    rows.hold(KEY('4117:0'), 'IV - E&Q_Rev01.docx', NOTICE);
    rows.hold(KEY('6001:0'), 'VI - Req_Rev02.docx', NOTICE);

    const result = await run();

    expect(result).toMatchObject({ read: 1, linked: 0, unlinked: 0, filesUnchanged: 2 });
    expect(jobs.calls).toEqual([]);
  });

  it('never signs in when no notice is due', async () => {
    const { run, reader, checks } = setup();
    checks.checks.set(NOTICE, new Date(NOW.getTime() - 3_600_000));
    checks.checks.set('EBRD-11111111', NOW);

    expect(await run()).toEqual({ open: 1, due: 0 });
    expect(reader?.sectionsRead).toEqual([]);
    // A notice no longer open is forgotten.
    expect([...checks.checks.keys()]).toEqual([NOTICE]);
  });

  it('reads a notice asked for by id whenever it was last read', async () => {
    const { run, reader, checks } = setup();
    checks.checks.set(NOTICE, NOW);

    const result = await run([NOTICE, 'EBRD-COM-9740-IFT-50601']);

    expect(reader?.sectionsRead).toEqual([EXERCISE.exerciseId]);
    expect(result).toMatchObject({ due: 1, unknown: ['EBRD-COM-9740-IFT-50601'] });
  });

  it('opens an exercise not yet accessed, and says interest was registered', async () => {
    const reader = new ScriptedExercises(
      [],
      new Map([[EXERCISE.exerciseId, sections('IV.docx', 'VI.docx')]]),
      new Map([[EXERCISE.eceppId, EXERCISE]]),
    );
    const { run } = setup({ reader });

    const result = await run();

    expect(reader.opened).toEqual(['41178046']);
    expect(result).toMatchObject({
      notes: ['ECEPP: accessed exercise 47176542 of notice 41178046; interest registered'],
    });
  });

  it('names the notices it found no exercise for, and reads them again only after a day', async () => {
    const reader = new ScriptedExercises([], new Map());
    const { run, checks } = setup({ reader });

    const result = await run();

    expect(reader.opened).toEqual(['41178046']);
    expect(result).toMatchObject({ read: 0, noExercise: 1, noExerciseIds: [NOTICE], linked: 0 });
    expect(checks.checks.get(NOTICE)).toEqual(NOW);
  });

  it('reads the ECEPP ID off the notice page when the stored copy has none', async () => {
    const asked: string[] = [];
    const { run } = setup({
      open: [{ id: NOTICE, eceppId: null }],
      fetchDetail: (displayId) => {
        asked.push(displayId);
        return Promise.resolve(eceppDetail(EXERCISE.eceppId));
      },
    });

    expect(await run()).toMatchObject({ read: 1, filesCaptured: 2 });
    expect(asked).toEqual(['41178046']);
  });

  it('touches no notice when the Response Manager cannot be read', async () => {
    const reader = new ScriptedExercises([EXERCISE], new Map());
    reader.responseManagerFails = true;
    const { run, checks } = setup({ reader });

    const result = await run();

    expect(result).toMatchObject({ stopped: 'response_manager', read: 0 });
    expect(reader.sectionsRead).toEqual([]);
    expect(checks.checks.size).toBe(0);
  });

  it('stops after two notices fail in a row and tries them again next run', async () => {
    const exercises = ['1', '2', '3'].map((n) => ({
      eceppId: `4000000${n}`,
      exerciseId: `5000000${n}`,
      name: '',
    }));
    const reader = new ScriptedExercises(exercises, new Map());
    reader.failing.add('50000001').add('50000002');
    const { run, checks } = setup({
      reader,
      open: exercises.map((exercise, index) => ({
        id: `EBRD-3000000${String(index + 1)}`,
        eceppId: exercise.eceppId,
      })),
    });

    const result = await run();

    expect(result).toMatchObject({ due: 3, failed: 2, stopped: 'upstream_failures' });
    expect(reader.sectionsRead).toEqual(['50000001', '50000002']);
    expect(checks.checks.size).toBe(0);
  });

  it('runs only when switched on, with an ECEPP account, and never beside an EBRD walk', async () => {
    expect(await setup({ enabled: false }).run()).toEqual({ skipped: 'disabled' });
    // Switched off, an operator can still try named notices.
    expect(await setup({ enabled: false }).run([NOTICE])).toMatchObject({ due: 1, read: 1 });
    expect(await setup({ reader: null }).run()).toEqual({ skipped: 'no_ecepp_account' });
    const walking = setup();
    await walking.leases.acquire(syncLease('ebrd').key);
    expect(await walking.run()).toEqual({ skipped: 'sync_in_progress', source: 'ebrd' });
  });
});
