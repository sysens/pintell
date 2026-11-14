import type { DocumentState, NoticeDetail, NoticeDocument } from '@ifi/contracts';
import { sampleDocument, sampleNotice } from '@ifi/sdk/testing';
import { urlKey } from '@pintell/documents/fetch';

import type { FeedChange, FeedState } from '../feed.js';
import type { DocumentRow, NoticeRow } from './memory-data.js';

// Feed states in the aggregator's contract shapes, and the stored rows they
// meet, for the mirror's tests.

export const NOW = new Date('2026-10-25T10:00:00.000Z');
export const TOR_ID = '0199f3c2-7a3e-7cc1-9a51-2b7f3b1a4d10';
export const TOR_URL = 'https://documents.example.org/tor.pdf';
export const TOR_SHA = 'a'.repeat(64);
export const NOTICE_ID = 'OP00412345';

export function noticeDocument(overrides: Partial<NoticeDocument> = {}): NoticeDocument {
  return {
    ...sampleDocument({ sha256: TOR_SHA, textChars: 11, sizeBytes: 2048 }),
    linkKind: 'tor',
    linkText: 'Terms of Reference',
    ...overrides,
  };
}

export function documentState(overrides: Partial<DocumentState> = {}): DocumentState {
  return {
    ...sampleDocument({ sha256: TOR_SHA, textChars: 11, sizeBytes: 2048 }),
    text: {
      text: 'Hello world',
      truncated: false,
      spans: [
        {
          spanId: 'p1_l1',
          page: 1,
          ordinal: 0,
          text: 'Hello world',
          x0: 10,
          top: 10,
          x1: 100,
          bottom: 20,
          pageWidth: 595,
          pageHeight: 842,
        },
      ],
    },
    ...overrides,
  };
}

export function notice(overrides: Partial<NoticeDetail> = {}): NoticeDetail {
  return sampleNotice({ id: NOTICE_ID, documents: [noticeDocument()], ...overrides });
}

export function upsert(state: FeedState, id: string, seq = '1'): FeedChange {
  return { kind: 'upsert', seq, id, state };
}

export function noticeChange(overrides: Partial<NoticeDetail> = {}, seq = '1'): FeedChange {
  const data = notice(overrides);
  return upsert({ entity: 'notice', data }, data.id, seq);
}

export function documentChange(overrides: Partial<DocumentState> = {}, seq = '2'): FeedChange {
  const data = documentState(overrides);
  return upsert({ entity: 'document', data }, data.id, seq);
}

/** A notice Pintell's own ingest stored. */
export function storedNotice(overrides: Partial<NoticeRow> = {}): NoticeRow {
  return {
    id: NOTICE_ID,
    source: 'worldbank',
    provenance: 'feed',
    title: 'Consulting services for road maintenance',
    noticeType: 'Request for Expression of Interest',
    noticeStatus: 'Published',
    noticeDate: '2026-10-01',
    deadlineAt: new Date('2026-11-01T12:00:00.000Z'),
    country: 'Uzbekistan',
    countries: ['Uzbekistan'],
    opportunityKind: 'current',
    category: 'consulting',
    categorySource: 'rules',
    contentChangedAt: new Date('2026-10-02T08:00:00.000Z'),
    ...overrides,
  };
}

/** A public document Pintell's own harvest stored, under its own id. */
export function storedDocument(overrides: Partial<DocumentRow> = {}): DocumentRow {
  return {
    id: '11111111-1111-4111-8111-111111111111',
    url: TOR_URL,
    urlHash: urlKey(TOR_URL),
    origin: 'mirrored',
    kind: 'tor',
    status: 'fetched',
    sha256: TOR_SHA,
    textChars: 11,
    storageKey: `documents/aa/${TOR_SHA}.pdf`,
    ...overrides,
  };
}
