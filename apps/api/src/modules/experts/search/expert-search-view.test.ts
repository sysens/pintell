import { expertSearchSchema, TRANSCRIPTION_QUEUED_PREFIX } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

import {
  matchPosition,
  searchState,
  searchText,
  shownPositions,
  toSearch,
} from './expert-search-view.js';
import { part, record } from './testing/search-fakes.js';

const unread = { readAt: null, failureCode: null, lastError: null };

describe('searchState', () => {
  it.each([
    ['awaiting_upload', 'uploading'],
    ['pending', 'processing'],
    ['fetched', 'reading'],
  ] as const)('shows a document that is %s as %s', (status, state) => {
    expect(searchState({ ...unread, status })).toEqual({ state, failureCode: null });
  });

  it('fails a search whose document was refused, with the reason the worker left', () => {
    expect(
      searchState({ ...unread, status: 'rejected', lastError: 'document_too_large: declared' }),
    ).toEqual({ state: 'failed', failureCode: 'document_too_large' });
    expect(searchState({ ...unread, status: 'rejected', lastError: 'something else' })).toEqual({
      state: 'failed',
      failureCode: 'document_rejected',
    });
    expect(searchState({ ...unread, status: 'no_text' })).toEqual({
      state: 'failed',
      failureCode: 'unsupported_document',
    });
  });

  it('shows a scan queued for transcription as being read, and a scan nobody reads as failed', () => {
    const queued = `${TRANSCRIPTION_QUEUED_PREFIX}a scan of 9 pages`;
    expect(searchState({ ...unread, status: 'no_text', lastError: queued })).toEqual({
      state: 'reading',
      failureCode: null,
    });
    expect(
      searchState({ ...unread, status: 'no_text', lastError: 'no usable text layer' }),
    ).toEqual({ state: 'failed', failureCode: 'unsupported_document' });
    // A transcription that failed ends the search itself, with its own code.
    const readAt = new Date('2026-11-20T10:05:00.000Z');
    expect(
      searchState({ status: 'no_text', lastError: queued, readAt, failureCode: 'quota_exhausted' }),
    ).toEqual({ state: 'failed', failureCode: 'quota_exhausted' });
  });

  it('lets the reading have the last word', () => {
    const readAt = new Date('2026-11-14T10:05:00.000Z');
    expect(searchState({ ...unread, status: 'fetched', readAt })).toEqual({
      state: 'ready',
      failureCode: null,
    });
    expect(
      searchState({ ...unread, status: 'fetched', readAt, failureCode: 'quota_exhausted' }),
    ).toEqual({ state: 'failed', failureCode: 'quota_exhausted' });
  });
});

describe('searchText', () => {
  it('says when the text that was read is a transcription of a scan', () => {
    expect(searchText({ textSource: 'extracted', textIncomplete: false })).toEqual({
      textSource: 'extracted',
      textIncomplete: false,
    });
    expect(searchText({ textSource: 'transcribed', textIncomplete: false })).toEqual({
      textSource: 'transcribed',
      textIncomplete: false,
    });
  });

  it('says when pages of the scan were not read', () => {
    expect(searchText({ textSource: 'transcribed', textIncomplete: true })).toEqual({
      textSource: 'transcribed',
      textIncomplete: true,
    });
  });

  it('names no source for a document without text', () => {
    expect(searchText({ textSource: null, textIncomplete: false })).toEqual({
      textSource: null,
      textIncomplete: false,
    });
  });
});

describe('the second reading of a scan', () => {
  /** The shown positions of a search, each as the API answers it. */
  function answered(
    stored: Parameters<typeof shownPositions>[0],
    source: 'extracted' | 'transcribed',
  ) {
    return shownPositions(stored, source).positions.map((position) =>
      matchPosition(position, undefined),
    );
  }

  it('shows each position with what the second reading said of its quote', () => {
    const stored = [
      part({ title: 'Team Leader', scanCheck: 'confirmed' }),
      part({
        title: 'Bridge Engineer',
        evidenceQuote: 'Bridge Engineer K-2',
        scanCheck: 'differs',
      }),
    ];
    expect(answered(stored, 'transcribed').map((position) => position.scanCheck)).toEqual([
      'confirmed',
      'differs',
    ]);
  });

  it('shows the quotes of a scan read before the check existed as not checked', () => {
    const [position] = answered([part({ title: 'Team Leader' })], 'transcribed');
    expect(position?.scanCheck).toBe('unchecked');
  });

  it('says nothing of a second reading for a document with a text layer', () => {
    const [position] = answered([part({ title: 'Team Leader' })], 'extracted');
    expect(position?.scanCheck).toBeNull();
  });
});

describe('shownPositions', () => {
  it('shows a position once, completed from every part of the document that states it', () => {
    const { positions, withheld } = shownPositions([
      part({ title: 'Quantity Surveyor', code: 'K-3', isKeyExpert: true, maxPoints: 20 }),
      part({ title: 'Quantity Surveyor (QS)', staffGroup: 'Key Staff', personMonths: 21 }),
      part({ title: 'Quantity Surveyor (QS)', isKeyExpert: true, generalExperienceYears: 10 }),
    ]);
    expect(positions).toHaveLength(1);
    expect(positions[0]).toMatchObject({
      id: 'p1',
      title: 'Quantity Surveyor',
      code: 'K-3',
      maxPoints: 20,
      personMonths: 21,
      generalExperienceYears: 10,
    });
    expect(withheld).toBe(0);
  });

  it('withholds what the document does not say and counts it', () => {
    const { positions, withheld } = shownPositions([
      part({ title: 'Team Leader' }),
      part({ title: 'Invented Expert', grounding: 'not_found' }),
      part({ title: 'Unquoted Expert', evidenceQuote: ' ' }),
    ]);
    expect(positions.map((position) => position.title)).toEqual(['Team Leader']);
    expect(withheld).toBe(2);
  });

  it('puts key experts first and leaves out the pools nobody is named for', () => {
    const { positions } = shownPositions([
      part({ title: 'Bridge Inspector', isKeyExpert: false }),
      part({ title: 'Road Inspector' }),
      part({ title: 'other non-key Experts', isKeyExpert: false }),
      part({ title: 'Team Leader', isKeyExpert: true }),
      part({ title: 'Materials Engineer', isKeyExpert: true }),
    ]);
    expect(positions.map((position) => [position.id, position.title])).toEqual([
      ['p1', 'Team Leader'],
      ['p2', 'Materials Engineer'],
      ['p3', 'Road Inspector'],
      ['p4', 'Bridge Inspector'],
    ]);
  });
});

describe('toSearch', () => {
  it('counts the positions of a search that was read, and none before', () => {
    const positions = [part({ title: 'Team Leader' }), part({ title: 'Quantity Surveyor' })];
    const ready = toSearch(record({ positions }));
    expect(expertSearchSchema.parse(ready)).toEqual(ready);
    expect(ready).toMatchObject({ state: 'ready', positionsFound: 2 });
    expect(toSearch(record({ positions, readAt: null }))).toMatchObject({
      state: 'reading',
      positionsFound: 0,
    });
  });
});
