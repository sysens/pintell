import { TRANSCRIPTION_QUEUED_PREFIX } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

import {
  fileState,
  type LinkedFile,
  PUBLIC_SCAN_LOST_MS,
  scansToQueue,
  scansWorthReading,
  type ScopeNotice,
} from './public-scan-rules.js';

const NOW = new Date('2026-12-01T09:00:00Z');
const RULES = { rfpInTor: true };
const HOUR = 60 * 60 * 1000;

/** A public ToR without a text layer, never tried, its bytes in the bucket. */
function scan(id: string, overrides: Partial<LinkedFile> = {}): LinkedFile {
  return {
    id,
    kind: 'tor',
    status: 'no_text',
    textChars: 0,
    format: 'pdf',
    hasTextLayer: false,
    pageCount: 6,
    stored: true,
    mirrored: false,
    lastError: 'no usable text layer',
    lastAttemptAt: new Date(NOW.getTime() - 24 * HOUR),
    nextAttemptAt: null,
    ...overrides,
  };
}

function text(id: string, chars: number, overrides: Partial<LinkedFile> = {}): LinkedFile {
  return scan(id, {
    status: 'fetched',
    textChars: chars,
    hasTextLayer: true,
    lastError: null,
    ...overrides,
  });
}

describe('fileState', () => {
  it('queues a scan never tried, one whose retry time came and one whose queued job was lost', () => {
    expect(fileState(scan('a'), NOW)).toBe('due');
    const retry = { lastError: 'spend_cap: transcription: the daily spend ceiling is reached' };
    expect(fileState(scan('b', { ...retry, nextAttemptAt: NOW }), NOW)).toBe('due');
    expect(
      fileState(scan('c', { ...retry, nextAttemptAt: new Date(NOW.getTime() + HOUR) }), NOW),
    ).toBe('waiting');
    const queued = `${TRANSCRIPTION_QUEUED_PREFIX}a scan of 6 pages`;
    expect(fileState(scan('d', { lastError: queued, lastAttemptAt: NOW }), NOW)).toBe('waiting');
    const lost = new Date(NOW.getTime() - PUBLIC_SCAN_LOST_MS);
    expect(fileState(scan('e', { lastError: queued, lastAttemptAt: lost }), NOW)).toBe('due');
  });

  it('never queues again a transcription that failed for good', () => {
    const billed = 'service_unavailable: transcription: invalid_output: no page markers';
    expect(fileState(scan('a', { lastError: billed, nextAttemptAt: null }), NOW)).toBe('none');
  });

  it('takes a scan of any length when a transcription can read it and its bytes can be had', () => {
    // A long scan is read as far as a text goes: its first pages.
    expect(fileState(scan('a', { pageCount: 400 }), NOW)).toBe('due');
    expect(fileState(scan('b', { pageCount: null }), NOW)).toBe('none');
    expect(fileState(scan('c', { hasTextLayer: null }), NOW)).toBe('none');
    expect(fileState(scan('d', { format: 'docx' }), NOW)).toBe('none');
    expect(fileState(scan('e', { stored: false, mirrored: false }), NOW)).toBe('none');
    expect(fileState(scan('f', { stored: false, mirrored: true }), NOW)).toBe('due');
    expect(fileState(text('g', 5_000), NOW)).toBe('readable');
    // A cover page is no text the reading takes.
    expect(fileState(text('h', 120), NOW)).toBe('none');
  });
});

describe('scansWorthReading', () => {
  it('pays only for the scans the reading would take, at most three documents', () => {
    const files = [
      text('tor-a', 40_000),
      text('tor-b', 30_000),
      scan('tor-scan', { pageCount: 12 }),
      scan('small-scan', { pageCount: 2 }),
      scan('esrs-scan', { kind: 'esrs', pageCount: 80 }),
    ];
    // 12 pages count as 24,000 characters: the scan ranks third, after the two texts.
    expect(scansWorthReading(files, NOW, RULES).map((file) => file.id)).toEqual(['tor-scan']);
  });

  it('counts a long scan only for the pages a transcription reads', () => {
    // 400 pages are read as 150: 300,000 characters, behind a 350,000-character text.
    const files = [
      text('long-text', 350_000),
      scan('long-scan', { pageCount: 400 }),
      text('short', 10_000),
      text('shorter', 9_000),
    ];
    expect(scansWorthReading(files, NOW, RULES).map((file) => file.id)).toEqual(['long-scan']);
    expect(
      scansWorthReading([...files, text('longer', 310_000)], NOW, RULES).map((file) => file.id),
    ).toEqual(['long-scan']);
    expect(
      scansWorthReading([...files, text('a', 310_000), text('b', 305_000)], NOW, RULES),
    ).toEqual([]);
  });

  it('counts a scan already on its way against the three', () => {
    const queued = `${TRANSCRIPTION_QUEUED_PREFIX}a scan of 9 pages`;
    const files = [
      text('tor-a', 40_000),
      scan('waiting', { pageCount: 9, lastError: queued, lastAttemptAt: NOW }),
      scan('due', { pageCount: 4 }),
      scan('also-due', { pageCount: 1 }),
    ];
    expect(scansWorthReading(files, NOW, RULES).map((file) => file.id)).toEqual(['due']);
  });

  it('transcribes a scan named as the qualification criteria, however long the texts beside it', () => {
    const files = [
      text('specification', 160_000),
      text('drawings', 150_000),
      text('requirements', 140_000),
      scan('criteria', {
        kind: 'rfp_section',
        pageCount: 4,
        names: ['IV - Eligibility and Qualification Criteria.pdf', null],
      }),
    ];
    expect(scansWorthReading(files, NOW, RULES).map((file) => file.id)).toEqual(['criteria']);
  });

  it('leaves out a kind the reading never takes', () => {
    const files = [scan('rfp', { kind: 'rfp_section' })];
    expect(scansWorthReading(files, NOW, { rfpInTor: false })).toEqual([]);
    expect(scansWorthReading(files, NOW, RULES).map((file) => file.id)).toEqual(['rfp']);
  });
});

describe('scansToQueue', () => {
  const notice = (noticeId: string, deadline: string | null, files: LinkedFile[]): ScopeNotice => ({
    noticeId,
    deadlineAt: deadline === null ? null : new Date(deadline),
    files,
  });

  it('takes the soonest deadline first, each scan once, within the limits', () => {
    const shared = scan('shared', { pageCount: 3 });
    const notices = [
      notice('LATE', '2026-12-20T00:00:00Z', [shared, scan('late-only')]),
      notice('UNDATED', null, [scan('undated')]),
      notice('SOON', '2026-12-05T00:00:00Z', [
        shared,
        scan('mirrored', { stored: false, mirrored: true }),
      ]),
    ];
    const queued = scansToQueue(notices, NOW, RULES, { transcriptions: 2, copies: 1 });
    expect(queued).toEqual([
      { documentId: 'mirrored', pages: 6, stored: false },
      { documentId: 'shared', pages: 3, stored: true },
      { documentId: 'late-only', pages: 6, stored: true },
    ]);
  });
});
