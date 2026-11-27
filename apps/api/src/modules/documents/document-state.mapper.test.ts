import { documentStateSchema, TRANSCRIPTION_QUEUED_PREFIX } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

import { toDocumentState } from './document-state.mapper.js';
import { stateRecord } from './testing/fakes.js';

describe('toDocumentState for what a source adapter records', () => {
  it('names a captured file by the name the bank served it under, with no URL', () => {
    const captured = toDocumentState(
      stateRecord({
        origin: 'captured',
        ownerOrganizationId: null,
        kind: 'rfp_section',
        url: null,
        filename: 'RFP Section 3 - Instructions to Consultants.pdf',
        status: 'fetched',
      }),
    );
    expect(documentStateSchema.parse(captured)).toEqual(captured);
    expect(captured).toMatchObject({
      origin: 'captured',
      kind: 'rfp_section',
      filename: 'RFP Section 3 - Instructions to Consultants.pdf',
      url: null,
      stage: 'ready',
      extraction: null,
    });
  });

  it('shows a cited web page as recorded, never as waiting for a fetch', () => {
    const reference = toDocumentState(
      stateRecord({
        origin: 'mirrored',
        ownerOrganizationId: null,
        kind: 'reference_link',
        url: 'https://www.adb.org/documents/adb-procurement-policy',
        status: 'pending',
      }),
    );
    expect(reference).toMatchObject({ kind: 'reference_link', stage: 'ready', filename: null });
  });
});

describe('toDocumentState for a scanned upload', () => {
  const scan = { status: 'no_text', hasTextLayer: false, textChars: 0, textSource: null } as const;

  it('keeps a scan queued for transcription in progress, so its page keeps polling', () => {
    const queued = toDocumentState(
      stateRecord({ ...scan, lastError: `${TRANSCRIPTION_QUEUED_PREFIX}a scan of 9 pages` }),
    );
    expect(documentStateSchema.parse(queued)).toEqual(queued);
    expect(queued).toMatchObject({ stage: 'queued', noTextReason: 'scan', textSource: null });
  });

  it('settles a scan nobody transcribes as before', () => {
    const unread = toDocumentState(stateRecord({ ...scan, lastError: 'no usable text layer' }));
    expect(unread).toMatchObject({ stage: 'ready', noTextReason: 'scan', textSource: null });
  });

  it('says that the text of a transcribed scan is a transcription', () => {
    const transcribed = toDocumentState(
      stateRecord({ hasTextLayer: false, textChars: 27_680, textSource: 'transcribed' }),
    );
    expect(transcribed).toMatchObject({ textSource: 'transcribed', noTextReason: null });
    expect(toDocumentState(stateRecord())).toMatchObject({ textSource: 'extracted' });
  });
});
