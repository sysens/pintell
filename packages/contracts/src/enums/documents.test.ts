import { describe, expect, it } from 'vitest';

import {
  awaitsTranscription,
  noTextReason,
  TRANSCRIPTION_QUEUED_PREFIX,
  UNOPENED_ARCHIVE_PREFIX,
} from './documents.js';

describe('noTextReason', () => {
  it('tells a scan from an unopened archive and from any other file without text', () => {
    expect(
      noTextReason({ status: 'no_text', hasTextLayer: false, lastError: 'no usable text layer' }),
    ).toBe('scan');
    expect(
      noTextReason({
        status: 'no_text',
        hasTextLayer: null,
        lastError: `${UNOPENED_ARCHIVE_PREFIX}encrypted: Wrong password`,
      }),
    ).toBe('archive');
    expect(
      noTextReason({
        status: 'no_text',
        hasTextLayer: null,
        lastError: 'unsupported: unrecognised format',
      }),
    ).toBe('unreadable');
  });

  it('gives no reason for a document that holds text or was never read', () => {
    expect(noTextReason({ status: 'fetched', hasTextLayer: true, lastError: null })).toBeNull();
    expect(
      noTextReason({ status: 'unreachable', hasTextLayer: null, lastError: 'http_error: 404' }),
    ).toBeNull();
  });
});

describe('awaitsTranscription', () => {
  it('holds only for a scan the worker queued for transcription', () => {
    const queued = `${TRANSCRIPTION_QUEUED_PREFIX}a scan of 9 pages`;
    expect(awaitsTranscription({ status: 'no_text', lastError: queued })).toBe(true);
    expect(awaitsTranscription({ status: 'no_text', lastError: 'no usable text layer' })).toBe(
      false,
    );
    expect(awaitsTranscription({ status: 'no_text', lastError: null })).toBe(false);
    // Once transcribed the row is `fetched`, whatever the note still says.
    expect(awaitsTranscription({ status: 'fetched', lastError: queued })).toBe(false);
  });
});
