import { documentStateSchema } from '@pintell/contracts';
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
