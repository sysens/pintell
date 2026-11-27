import { awaitsTranscription } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

import {
  attemptFailure,
  type ExtractedContent,
  extractedContent,
  filenameFromUrl,
  isTranscribableScan,
  queuedForTranscription,
} from './document-outcome.js';

const now = new Date('2026-09-24T08:00:00.000Z');
const HOUR = 3_600_000;

describe('attemptFailure', () => {
  it('retries an access wall after two hours, doubling per attempt (borrowers open folders late)', () => {
    const wall = {
      kind: 'access_denied',
      finalUrl: 'https://drive.test/x',
      status: 200,
      detail: 'request access page',
    } as const;
    const first = attemptFailure(wall, 0, now);
    expect(first).toMatchObject({ status: 'access_denied', attempts: 1, httpStatus: 200 });
    expect(first.nextAttemptAt?.getTime()).toBe(now.getTime() + 2 * HOUR);
    const third = attemptFailure(wall, 2, now);
    expect(third.nextAttemptAt?.getTime()).toBe(now.getTime() + 8 * HOUR);
  });

  it('caps the backoff at three days, never writing a document off', () => {
    const down = { kind: 'unreachable', reason: 'timeout', detail: 'no answer' } as const;
    const late = attemptFailure(down, 40, now);
    expect(late.status).toBe('unreachable');
    expect(late.nextAttemptAt?.getTime()).toBe(now.getTime() + 72 * HOUR);
  });

  it('follows the deployment retry policy (HARVEST_RETRY_BASE_MINUTES / _MAX_DAYS)', () => {
    const down = { kind: 'unreachable', reason: 'timeout', detail: 'no answer' } as const;
    const policy = { baseMinutes: 30, maxDays: 1 };
    expect(attemptFailure(down, 0, now, policy).nextAttemptAt?.getTime()).toBe(
      now.getTime() + HOUR / 2,
    );
    expect(attemptFailure(down, 40, now, policy).nextAttemptAt?.getTime()).toBe(
      now.getTime() + 24 * HOUR,
    );
  });

  it('settles a refused URL: asking again changes nothing', () => {
    const refused = {
      kind: 'rejected',
      reason: 'forbidden_address',
      detail: '10.0.0.5 is private',
    } as const;
    const failure = attemptFailure(refused, 0, now);
    expect(failure).toMatchObject({ status: 'rejected', nextAttemptAt: null, httpStatus: null });
    expect(failure.lastError).toBe('forbidden_address: 10.0.0.5 is private');
  });

  it('keeps the HTTP status of an error answer', () => {
    const gone = {
      kind: 'unreachable',
      reason: 'http_error',
      status: 404,
      detail: 'not found',
    } as const;
    expect(attemptFailure(gone, 1, now)).toMatchObject({
      status: 'unreachable',
      attempts: 2,
      httpStatus: 404,
    });
  });
});

describe('extractedContent', () => {
  const text = 'Qualification requirements. '.repeat(20);

  it('marks readable text as fetched, with PDF spans kept', () => {
    const span = {
      spanId: 'p1_l1',
      page: 1,
      ordinal: 0,
      text: 'Qualification',
      x0: 1,
      top: 2,
      x1: 3,
      bottom: 4,
      pageWidth: 595,
      pageHeight: 842,
    };
    const content = extractedContent({
      kind: 'ok',
      extraction: {
        format: 'pdf',
        text,
        pageCount: 1,
        hasTextLayer: true,
        truncated: false,
        pages: [text],
        spans: [span],
        spansTruncated: false,
        failedPages: [],
      },
    });
    expect(content).toMatchObject({
      status: 'fetched',
      format: 'pdf',
      problem: null,
      pageCount: 1,
    });
    expect(content.spans).toEqual([span]);
  });

  it('marks a near-empty parse as no_text: a cover page or a scan, not a readable document', () => {
    const content = extractedContent({
      kind: 'ok',
      extraction: {
        format: 'docx',
        text: 'Cover page',
        pageCount: null,
        hasTextLayer: true,
        truncated: false,
      },
    });
    expect(content).toMatchObject({ status: 'no_text', problem: 'no usable text layer' });
  });

  it('records why an unreadable file produced nothing', () => {
    expect(extractedContent({ kind: 'unsupported', reason: 'unrecognised format' })).toMatchObject({
      status: 'no_text',
      format: null,
      problem: 'unsupported: unrecognised format',
    });
    expect(
      extractedContent({ kind: 'failed', format: 'pdf', reason: 'encrypted', detail: 'password' }),
    ).toMatchObject({ status: 'no_text', format: 'pdf', problem: 'encrypted: password', text: '' });
  });
});

describe('isTranscribableScan', () => {
  const scan: ExtractedContent = {
    status: 'no_text',
    format: 'pdf',
    pageCount: 9,
    hasTextLayer: false,
    text: '',
    truncated: false,
    spans: [],
    problem: 'no usable text layer',
  };

  it('holds for a PDF that opened, has pages and no text layer', () => {
    expect(isTranscribableScan(scan, 150)).toBe(true);
    expect(isTranscribableScan({ ...scan, pageCount: 150 }, 150)).toBe(true);
  });

  it('does not hold for a longer scan, a file that never opened, or a file with text', () => {
    expect(isTranscribableScan({ ...scan, pageCount: 151 }, 150)).toBe(false);
    // Damaged or encrypted: no page count was read, and no text layer was looked for.
    expect(isTranscribableScan({ ...scan, pageCount: null, hasTextLayer: null }, 150)).toBe(false);
    expect(isTranscribableScan({ ...scan, format: 'docx', pageCount: null }, 150)).toBe(false);
    expect(isTranscribableScan({ ...scan, status: 'fetched', hasTextLayer: true }, 150)).toBe(
      false,
    );
  });

  it('is recorded as queued with the note the API reads', () => {
    const queued = queuedForTranscription(scan);
    expect(queued).toMatchObject({ status: 'no_text', hasTextLayer: false, pageCount: 9 });
    expect(awaitsTranscription({ status: queued.status, lastError: queued.problem })).toBe(true);
  });
});

describe('filenameFromUrl', () => {
  it('takes the last path segment, decoded', () => {
    expect(filenameFromUrl('https://docs.test/files/Terms%20of%20Reference.pdf?dl=1')).toBe(
      'Terms of Reference.pdf',
    );
    expect(filenameFromUrl('https://docs.test/')).toBeNull();
    expect(filenameFromUrl('https://docs.test/bad%E0%A4%A.pdf')).toBe('bad%E0%A4%A.pdf');
  });
});
