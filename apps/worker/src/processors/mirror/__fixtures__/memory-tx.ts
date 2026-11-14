import type {
  AwardInsert,
  BidderInsert,
  Discrepancy,
  DocumentInsert,
  DocumentTextWrite,
  DocumentUpdate,
  FeedPosition,
  FxRateInsert,
  LinkWrite,
  MirrorTx,
  NoticeInsert,
  NoticeUpdate,
  ProjectDocumentInsert,
  ProjectInsert,
  SanctionInsert,
  SeedProgress,
  SyncRunInsert,
  TeamLeadInsert,
} from '../store.js';
import { discrepancyKey } from './memory-data.js';
import { MemoryMirrorReads } from './memory-reads.js';

/** The writes, over the same maps (a transaction copies them first, see memory-store.ts). */
export class MemoryMirrorTx extends MemoryMirrorReads implements MirrorTx {
  insertNotice(row: NoticeInsert): Promise<void> {
    if (!this.data.notices.has(row.id)) {
      this.data.notices.set(row.id, { ...row, provenance: 'feed' });
    }
    return Promise.resolve();
  }

  updateNotice(id: string, set: NoticeUpdate): Promise<void> {
    const row = this.data.notices.get(id);
    if (row !== undefined) {
      this.data.notices.set(id, { ...row, ...set });
    }
    return Promise.resolve();
  }

  markNoticeDeleted(id: string, at: Date): Promise<void> {
    return this.updateNotice(id, { upstreamDeletedAt: at });
  }

  deleteNotice(id: string): Promise<void> {
    this.data.notices.delete(id);
    this.data.links.delete(id);
    this.data.awards.delete(id);
    return Promise.resolve();
  }

  insertDocument(row: DocumentInsert): Promise<boolean> {
    const id = row.id ?? crypto.randomUUID();
    // The unique keys of `documents`: the id, a public row's URL hash, a source key.
    const taken = [...this.data.documents.values()].some(
      (stored) =>
        stored.id === id ||
        ((row.urlHash ?? null) !== null &&
          stored.urlHash === row.urlHash &&
          (stored.ownerOrganizationId ?? null) === null) ||
        ((row.sourceKey ?? null) !== null && stored.sourceKey === row.sourceKey),
    );
    if (taken) {
      return Promise.resolve(false);
    }
    this.data.documents.set(id, { status: 'pending', kind: 'other', textChars: 0, ...row, id });
    return Promise.resolve(true);
  }

  updateDocument(id: string, set: DocumentUpdate): Promise<void> {
    const row = this.data.documents.get(id);
    if (row !== undefined) {
      this.data.documents.set(id, { ...row, ...set });
    }
    return Promise.resolve();
  }

  replaceDocumentText(id: string, text: DocumentTextWrite | null): Promise<void> {
    if (text === null) {
      this.data.texts.delete(id);
    } else {
      this.data.texts.set(id, text);
    }
    return Promise.resolve();
  }

  deleteDocument(id: string): Promise<void> {
    this.data.documents.delete(id);
    this.data.texts.delete(id);
    for (const [noticeId, links] of this.data.links) {
      this.data.links.set(
        noticeId,
        links.filter((link) => link.documentId !== id),
      );
    }
    return Promise.resolve();
  }

  writeLinks(
    noticeId: string,
    upsert: readonly LinkWrite[],
    remove: readonly string[],
  ): Promise<void> {
    const kept = (this.data.links.get(noticeId) ?? []).filter(
      (link) =>
        !remove.includes(link.documentId) &&
        !upsert.some((next) => next.documentId === link.documentId),
    );
    this.data.links.set(noticeId, [...kept, ...upsert]);
    return Promise.resolve();
  }

  upsertTeamLeads(rows: readonly TeamLeadInsert[]): Promise<void> {
    for (const row of rows) {
      this.data.teamLeads.set(row.slug, { ...this.data.teamLeads.get(row.slug), ...row });
    }
    return Promise.resolve();
  }

  deleteTeamLead(slug: string): Promise<void> {
    this.data.teamLeads.delete(slug);
    return Promise.resolve();
  }

  upsertProject(
    row: ProjectInsert,
    documents: readonly ProjectDocumentInsert[],
    teamLeads: readonly { readonly slug: string; readonly position: number }[],
  ): Promise<void> {
    this.data.projects.set(row.id, { ...this.data.projects.get(row.id), ...row });
    this.data.projectDocuments.set(row.id, [...documents]);
    this.data.projectTeamLeads.set(
      row.id,
      teamLeads.map((lead) => ({ ...lead })),
    );
    return Promise.resolve();
  }

  deleteProject(id: string): Promise<void> {
    this.data.projects.delete(id);
    return Promise.resolve();
  }

  upsertAward(row: AwardInsert, bidders: readonly BidderInsert[]): Promise<void> {
    this.data.awards.set(row.noticeId, { ...this.data.awards.get(row.noticeId), ...row });
    this.data.bidders.set(row.noticeId, [...bidders]);
    return Promise.resolve();
  }

  deleteAward(noticeId: string): Promise<void> {
    this.data.awards.delete(noticeId);
    this.data.bidders.delete(noticeId);
    return Promise.resolve();
  }

  upsertFxRate(row: FxRateInsert): Promise<void> {
    this.data.fxRates.set(`${row.currency}:${row.rateDate}`, row);
    return Promise.resolve();
  }

  deleteFxRate(currency: string, date: string): Promise<void> {
    this.data.fxRates.delete(`${currency}:${date}`);
    return Promise.resolve();
  }

  upsertSanction(row: SanctionInsert): Promise<void> {
    this.data.sanctions.set(row.id ?? crypto.randomUUID(), row);
    return Promise.resolve();
  }

  deleteSanction(id: string): Promise<void> {
    this.data.sanctions.delete(id);
    return Promise.resolve();
  }

  upsertSyncRun(row: SyncRunInsert): Promise<void> {
    this.data.syncRuns.set(row.id ?? crypto.randomUUID(), row);
    return Promise.resolve();
  }

  deleteSyncRun(id: string): Promise<void> {
    this.data.syncRuns.delete(id);
    return Promise.resolve();
  }

  inheritSectors(scope: { readonly noticeIds: readonly string[] }): Promise<void> {
    this.data.inherited.push(...scope.noticeIds);
    return Promise.resolve();
  }

  saveCursor(position: FeedPosition): Promise<void> {
    this.data.state = {
      ...this.data.state,
      cursor: position.cursor,
      cursorMode: position.mode,
      appliedSeq: position.appliedSeq,
      caughtUpAt: position.caughtUpAt ?? this.data.state.caughtUpAt,
      seededAt: position.seededAt ?? this.data.state.seededAt,
    };
    return Promise.resolve();
  }

  saveSeed(seed: SeedProgress | null): Promise<void> {
    this.data.state = { ...this.data.state, seed };
    return Promise.resolve();
  }

  writeDiscrepancies(found: readonly Discrepancy[]): Promise<void> {
    for (const item of found) {
      this.data.discrepancies.set(discrepancyKey(item), item);
    }
    return Promise.resolve();
  }
}
