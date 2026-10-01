import { afterEach, describe, expect, it } from 'vitest';

import { citationKey, useCitationDock, type DockedCitation } from './dock-store';

const TEXT: DockedCitation = {
  key: 'text:chunk_1:10-80',
  title: 'Rural roads — notice',
  sourceType: 'notice',
  noticeId: 'OP00459233',
  page: null,
  snippet: 'Bidders shall have completed…',
  citation: { kind: 'text', chunkId: 'chunk_1', documentId: null, start: 10, end: 80 },
};

const PDF: DockedCitation = {
  key: 'pdf',
  title: 'Bidding document',
  sourceType: 'document',
  noticeId: 'OP00459233',
  page: 12,
  snippet: 'Average annual turnover…',
  citation: {
    kind: 'pdf',
    documentId: 'doc_1',
    page: 12,
    pageWidth: 595,
    pageHeight: 842,
    boxes: [{ x0: 72, top: 100, x1: 520, bottom: 114 }],
  },
};

afterEach(() => {
  useCitationDock.setState({ open: null, width: null, openedOn: null });
});

describe('citation dock store', () => {
  it('opens a citation and replaces it with the next one', () => {
    useCitationDock.getState().show(TEXT, '/chat');
    expect(useCitationDock.getState().open).toBe(TEXT);
    useCitationDock.getState().show(PDF, '/chat');
    expect(useCitationDock.getState().open).toBe(PDF);
  });

  it('closes on another page but not on a query-string change of the same page', () => {
    useCitationDock.getState().show(TEXT, '/search');
    useCitationDock.getState().syncPath('/search');
    expect(useCitationDock.getState().open).toBe(TEXT);
    useCitationDock.getState().syncPath('/chat');
    expect(useCitationDock.getState().open).toBeNull();
  });

  it('keeps the dragged width when the dock closes', () => {
    useCitationDock.getState().setWidth(540);
    useCitationDock.getState().show(TEXT, '/chat');
    useCitationDock.getState().close();
    expect(useCitationDock.getState().open).toBeNull();
    expect(useCitationDock.getState().width).toBe(540);
  });

  it('keys passages by what locates them', () => {
    expect(citationKey(TEXT.citation)).toBe('text:chunk_1:10-80');
    expect(citationKey(PDF.citation)).toBe('pdf:doc_1:12:72,100');
  });
});
