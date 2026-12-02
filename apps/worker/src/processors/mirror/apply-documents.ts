import type { DocumentState, IfiDocument, NoticeDetail } from '@ifi/contracts';
import type { WrittenNotice } from '@pintell/domain/tenders';

import {
  documentRef,
  type FeedLink,
  planDocument,
  planLinks,
  textChanged,
  textWrite,
} from './document-plan.js';
import { contentChanged, noticeColumns } from './notice-columns.js';
import type { Discrepancy, DocumentUpdate, MirrorTx } from './store.js';

/** What applying a batch did, for follow-ups, the run record and the console. */
export interface ApplyOutcome {
  applied: number;
  readonly created: WrittenNotice[];
  readonly updated: WrittenNotice[];
  /** Local ids of documents whose text was (re)written and can be read. */
  readonly readableDocuments: string[];
  readonly noticeIds: string[];
  readonly projectIds: string[];
  /** Rows a delete left in place, and why. */
  readonly kept: Discrepancy[];
  /** Changes that could not be applied as sent. */
  readonly conflicts: Discrepancy[];
  sanctions: boolean;
  fxRates: boolean;
  /** An award or its bidders changed: which spellings are one firm may have too. */
  awards: boolean;
}

export function emptyOutcome(): ApplyOutcome {
  return {
    applied: 0,
    created: [],
    updated: [],
    readableDocuments: [],
    noticeIds: [],
    projectIds: [],
    kept: [],
    conflicts: [],
    sanctions: false,
    fxRates: false,
    awards: false,
  };
}

function written(feed: NoticeDetail): WrittenNotice {
  return {
    id: feed.id,
    noticeType: feed.kind,
    deadlineAt: feed.deadlineAt === null ? null : new Date(feed.deadlineAt),
    noticeStatus: feed.status,
    publishedOn: feed.publishedAt,
    countries: feed.countries,
    hasBody: feed.bodyHtml !== null,
  };
}

/**
 * A new document whose id, URL hash or source key a stored row already holds
 * (a row kept after the aggregator deleted it, now mapped to another id):
 * reported for an operator instead of aborting the batch on the unique key.
 */
const HELD = 'a stored document already holds its id, URL or source key';

/**
 * A document as a notice lists it: metadata without text. A stored row only
 * takes its identity (the aggregator id, title, file name, kind); a new one is
 * a placeholder — `pending`, no digest, no text — so the document's own change,
 * which carries the text, is never mistaken for one already applied.
 */
function referenceUpdate(feed: IfiDocument): DocumentUpdate {
  return { ifiId: feed.id, kind: feed.kind, title: feed.title, filename: feed.filename };
}

async function applyReferences(
  tx: MirrorTx,
  documents: readonly IfiDocument[],
  seq: string,
  outcome: ApplyOutcome,
): Promise<Map<string, string>> {
  const resolved = await tx.resolveDocuments(documents.map(documentRef));
  const localIds = new Map<string, string>();
  for (const document of documents) {
    const match = resolved.get(document.id) ?? null;
    if (match !== null) {
      await tx.updateDocument(match.local.id, referenceUpdate(document));
      localIds.set(document.id, match.local.id);
      continue;
    }
    const plan = planDocument(document, null);
    if (plan.action !== 'insert') {
      const reason = plan.action === 'conflict' ? plan.reason : 'unexpected match';
      outcome.conflicts.push(conflict('document', document.id, reason, seq));
      continue;
    }
    const inserted = await tx.insertDocument({
      ...plan.row,
      status: 'pending',
      sha256: null,
      textChars: 0,
      hasTextLayer: null,
      fetchedAt: null,
    });
    if (!inserted) {
      // The aggregator spells one page two ways (`https://www.cepo.cd` and `…cepo.cd/`)
      // under two ids; the row that holds the URL is that page. The notice links to
      // it, and the row keeps its own mapping (2026-11-30: five portal links).
      const urlHash = plan.row.urlHash ?? null;
      const holder = urlHash === null ? null : await tx.documentHoldingUrl(urlHash);
      if (holder !== null) {
        localIds.set(document.id, holder);
        continue;
      }
      outcome.conflicts.push(conflict('document', document.id, HELD, seq));
      continue;
    }
    localIds.set(document.id, plan.id);
  }
  return localIds;
}

export function conflict(
  entity: string,
  entityId: string,
  reason: string,
  seq: string,
): Discrepancy {
  return { entity, entityId, field: 'apply_conflict', local: null, feed: reason, seq };
}

/** A notice, the documents it lists, and its links (docs/MIRROR.md, "Documents"). */
export async function applyNotice(
  tx: MirrorTx,
  feed: NoticeDetail,
  seq: string,
  now: Date,
  outcome: ApplyOutcome,
): Promise<void> {
  const stored = (await tx.notices([feed.id])).get(feed.id) ?? null;
  const columns = noticeColumns(feed, stored, now);
  if (stored === null) {
    await tx.insertNotice(columns.insert);
    outcome.created.push(written(feed));
  } else {
    await tx.updateNotice(feed.id, columns.update);
    if (contentChanged(feed, stored)) {
      outcome.updated.push(written(feed));
    }
  }
  const localIds = await applyReferences(tx, feed.documents, seq, outcome);
  const links: FeedLink[] = feed.documents.flatMap((document) => {
    const documentId = localIds.get(document.id);
    return documentId === undefined
      ? []
      : [{ documentId, kind: document.linkKind, linkText: document.linkText }];
  });
  const plan = planLinks(
    links,
    await tx.noticeLinks(feed.id),
    (stored?.provenance ?? 'feed') === 'feed',
  );
  if (plan.upsert.length > 0 || plan.remove.length > 0) {
    await tx.writeLinks(feed.id, plan.upsert, plan.remove);
  }
  outcome.noticeIds.push(feed.id);
  outcome.applied += 1;
}

/** A document's own change: its metadata, and its text and line index when they moved. */
export async function applyDocument(
  tx: MirrorTx,
  state: DocumentState,
  seq: string,
  now: Date,
  outcome: ApplyOutcome,
): Promise<void> {
  const resolved = (await tx.resolveDocuments([documentRef(state)])).get(state.id) ?? null;
  const plan = planDocument(state, resolved);
  if (plan.action === 'conflict') {
    outcome.conflicts.push(conflict('document', state.id, plan.reason, seq));
    return;
  }
  const changed = textChanged(state, resolved?.local ?? null);
  if (plan.action === 'insert') {
    if (!(await tx.insertDocument(plan.row))) {
      outcome.conflicts.push(conflict('document', state.id, HELD, seq));
      return;
    }
  } else {
    await tx.updateDocument(plan.id, plan.set);
  }
  if (changed) {
    const text = textWrite(state);
    await tx.replaceDocumentText(plan.id, text, now);
    if (text !== null && state.status === 'fetched') {
      outcome.readableDocuments.push(plan.id);
    }
  }
  outcome.applied += 1;
}
