import type { Citation, CitationSourceType } from '@pintell/contracts';
import { create } from 'zustand';

/** What the dock shows: one cited passage, with enough to title and locate it. */
export interface DockedCitation {
  /** Stable identity: reopening the same passage is a no-op, a different one replaces it. */
  key: string;
  title: string;
  sourceType: CitationSourceType;
  noticeId: string | null;
  page: number | null;
  snippet: string;
  citation: Exclude<Citation, { kind: 'record' }>;
}

export interface CitationDockState {
  open: DockedCitation | null;
  /** The width the reader dragged the dock to; null for the default. Survives closing. */
  width: number | null;
  /** The page the dock was opened on; another page closes it. */
  openedOn: string | null;
  show: (citation: DockedCitation, pathname: string) => void;
  close: () => void;
  setWidth: (width: number | null) => void;
  /** Called on every route change: leaving the page closes the source, the width stays. */
  syncPath: (pathname: string) => void;
}

/**
 * The citation dock, owned outside the component tree because a badge deep
 * inside a chat answer or a search result must open a column beside the whole
 * page. Keyed on the path only: the search page writes its query into the URL,
 * and closing the source on every search would be the same fault from the other side.
 */
export const useCitationDock = create<CitationDockState>()((set, get) => ({
  open: null,
  width: null,
  openedOn: null,
  show: (citation, pathname) => {
    set({ open: citation, openedOn: pathname });
  },
  close: () => {
    set({ open: null, openedOn: null });
  },
  setWidth: (width) => {
    set({ width });
  },
  syncPath: (pathname) => {
    const { open, openedOn } = get();
    if (open !== null && openedOn !== pathname) {
      set({ open: null, openedOn: null });
    }
  },
}));

/** A citation key for a passage, from what identifies it. */
export function citationKey(citation: DockedCitation['citation']): string {
  return citation.kind === 'pdf'
    ? `pdf:${citation.documentId}:${String(citation.page)}:${citation.boxes.map((box) => `${String(box.x0)},${String(box.top)}`).join(';')}`
    : `text:${citation.chunkId}:${String(citation.start)}-${String(citation.end)}`;
}
