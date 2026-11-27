import type { DocumentState } from '@pintell/contracts';
import { screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { documentGroups } from '@/lib/tenders/opportunity-rows';
import { renderWithIntl } from '@/testing/render';

import { DocumentsBlock } from './documents-block';

vi.mock('@/lib/compliance/use-open-document', () => ({ useOpenDocument: () => vi.fn() }));

function held(
  id: string,
  kind: DocumentState['kind'],
  filename: string | null,
  title: string | null = null,
): DocumentState {
  return {
    id,
    kind,
    origin: kind === 'reference_link' ? 'mirrored' : 'captured',
    status: kind === 'reference_link' ? 'pending' : 'fetched',
    stage: 'ready',
    filename,
    title,
    url: kind === 'reference_link' ? 'https://www.adb.org/documents/adb-procurement-policy' : null,
    format: kind === 'reference_link' ? null : 'pdf',
    sizeBytes: 1000,
    pageCount: 3,
    textChars: 6761,
    hasTextLayer: true,
    noTextReason: null,
    textSource: null,
    attempts: 1,
    error: null,
    extraction: null,
    createdAt: '2026-09-20T10:00:00.000Z',
    updatedAt: '2026-09-20T10:00:00.000Z',
    fetchedAt: '2026-09-20T10:00:00.000Z',
  };
}

describe('DocumentsBlock', () => {
  it('groups the documents by role in reading order, cited pages last', () => {
    const groups = documentGroups([
      held('3', 'reference_link', null),
      held('2', 'rfp_section', 'RFP Section 4 - Data Sheet.pdf'),
      held('1', 'tor', 'Terms of Reference.pdf'),
    ]);
    renderWithIntl(
      <DocumentsBlock groups={groups} tor={{ state: 'none' }} tenderTitle="T" viewer="member" />,
    );
    const headings = screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent);
    expect(headings).toEqual([
      'Terms of Reference (1)',
      'Request for proposals section (1)',
      'Referenced web page (1)',
    ]);
    expect(
      screen.getByRole('button', { name: 'Open Terms of Reference.pdf in a new tab' }),
    ).toBeTruthy();
    expect(screen.getAllByText('PDF · Downloaded from the bank’s portal')).toHaveLength(2);
    expect(screen.getByText('adb.org/documents/adb-procurement-policy')).toBeTruthy();
  });

  it('names a file by the portal section it sits in', () => {
    const groups = documentGroups([
      held('1', 'rfp_section', 'IV - Criteria.docx', '4. Eligibility and Qualification Criteria'),
      held('2', 'reference_link', null, '6. Forms — Form A.pdf'),
    ]);
    renderWithIntl(
      <DocumentsBlock groups={groups} tor={{ state: 'none' }} tenderTitle="T" viewer="member" />,
    );
    expect(
      screen.getByText('4. Eligibility and Qualification Criteria — IV - Criteria.docx'),
    ).toBeTruthy();
    expect(screen.getByText('6. Forms — Form A.pdf')).toBeTruthy();
  });

  it('says why a file gave no text: a scan, or an archive it could not open', () => {
    const scan = { ...held('1', 'tor', 'Scanned ToR.pdf'), status: 'no_text' as const };
    const archive = { ...held('2', 'bidding', 'Forms.zip'), status: 'no_text' as const };
    const groups = documentGroups([
      { ...scan, hasTextLayer: false, noTextReason: 'scan' },
      { ...archive, format: null, hasTextLayer: null, noTextReason: 'archive' },
    ]);
    renderWithIntl(
      <DocumentsBlock groups={groups} tor={{ state: 'none' }} tenderTitle="T" viewer="member" />,
    );
    expect(
      screen.getByText('PDF · Downloaded from the bank’s portal · No text layer (a scan)'),
    ).toBeTruthy();
    expect(
      screen.getByText('Downloaded from the bank’s portal · Archive (not opened)'),
    ).toBeTruthy();
  });

  it('says how to obtain the ToR while none is held', () => {
    renderWithIntl(
      <DocumentsBlock
        groups={[]}
        tor={{ state: 'email', email: 'piu@mded.gov.md' }}
        tenderTitle="T"
        viewer="member"
      />,
    );
    expect(screen.getByRole('link', { name: /Request by e-mail/ })).toBeTruthy();
  });

  it('is not shown to a visitor', () => {
    const { container } = renderWithIntl(
      <DocumentsBlock
        groups={[]}
        tor={{ state: 'email', email: 'a@b.c' }}
        tenderTitle="T"
        viewer="visitor"
      />,
    );
    expect(container.innerHTML).toBe('');
  });
});
