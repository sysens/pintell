import { excluded, inheritProjectSectors } from '@pintell/db';
import {
  awardBidders,
  contractAwards,
  documents,
  documentSpans,
  documentTexts,
  EXTRACTED_TEXT,
  fxRates,
  mirrorState,
  noticeDocuments,
  notices,
  projectDocuments,
  projects,
  projectTeamLeads,
  sanctionsEntries,
  syncRuns,
  teamLeads,
} from '@pintell/db/schema';
import { and, eq, inArray } from 'drizzle-orm';

import { upsertDiscrepancies } from './discrepancy-writes.js';
import { DrizzleMirrorReads } from './drizzle-reads.js';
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
  MirrorWrites,
  NoticeInsert,
  NoticeUpdate,
  ProjectDocumentInsert,
  ProjectInsert,
  SanctionInsert,
  SeedProgress,
  SyncRunInsert,
  TeamLeadInsert,
} from './store.js';

/** The single row of `mirror_state` this feed uses. */
export const MIRROR_FEED_ID = 'ifi';
/** Rows per multi-row insert: well inside PostgreSQL's 65 535 parameters. */
const CHUNK = 1000;

/** Every column of `row` but its key, as the SET of an upsert on that key. */
function updatable<Row extends { readonly id?: string }>(row: Row): Omit<Row, 'id'> {
  return Object.fromEntries(Object.entries(row).filter(([key]) => key !== 'id')) as Omit<Row, 'id'>;
}

function chunks<T>(rows: readonly T[]): T[][] {
  const out: T[][] = [];
  for (let start = 0; start < rows.length; start += CHUNK) {
    out.push(rows.slice(start, start + CHUNK));
  }
  return out;
}

/**
 * The mirror's reads and writes on one executor (the batch's transaction).
 * Each write states only the aggregator-owned columns it was handed: upserts
 * update those, so a Pintell-only column (enrichment, overrides, bookkeeping)
 * is never touched.
 */
export class DrizzleMirrorTx extends DrizzleMirrorReads implements MirrorWrites {
  async insertNotice(row: NoticeInsert): Promise<void> {
    await this.db.insert(notices).values(row).onConflictDoNothing({ target: notices.id });
  }

  async updateNotice(id: string, set: NoticeUpdate): Promise<void> {
    await this.db.update(notices).set(set).where(eq(notices.id, id));
  }

  async markNoticeDeleted(id: string, at: Date): Promise<void> {
    await this.db.update(notices).set({ upstreamDeletedAt: at }).where(eq(notices.id, id));
  }

  async deleteNotice(id: string): Promise<void> {
    await this.db.delete(notices).where(eq(notices.id, id));
  }

  async insertDocument(row: DocumentInsert): Promise<boolean> {
    // No conflict target: the id, a public row's URL hash and a captured row's
    // source key are all unique, and any of them taken must not abort the batch.
    const inserted = await this.db
      .insert(documents)
      .values(row)
      .onConflictDoNothing()
      .returning({ id: documents.id });
    return inserted.length > 0;
  }

  async updateDocument(id: string, set: DocumentUpdate): Promise<void> {
    await this.db.update(documents).set(set).where(eq(documents.id, id));
  }

  async replaceDocumentText(id: string, text: DocumentTextWrite | null, at: Date): Promise<void> {
    await this.db.delete(documentSpans).where(eq(documentSpans.documentId, id));
    if (text === null) {
      await this.db.delete(documentTexts).where(eq(documentTexts.documentId, id));
      return;
    }
    // The feed's text is a parser's: it replaces a transcription, mark and record.
    const row = { text: text.text, truncated: text.truncated, extractedAt: at, ...EXTRACTED_TEXT };
    await this.db
      .insert(documentTexts)
      .values({ documentId: id, ...row })
      .onConflictDoUpdate({ target: documentTexts.documentId, set: row });
    for (const part of chunks(text.spans)) {
      await this.db.insert(documentSpans).values(part.map((span) => ({ ...span, documentId: id })));
    }
  }

  async deleteDocument(id: string): Promise<void> {
    await this.db.delete(documents).where(eq(documents.id, id));
  }

  async writeLinks(
    noticeId: string,
    upsert: readonly LinkWrite[],
    remove: readonly string[],
  ): Promise<void> {
    if (remove.length > 0) {
      await this.db
        .delete(noticeDocuments)
        .where(
          and(
            eq(noticeDocuments.noticeId, noticeId),
            inArray(noticeDocuments.documentId, [...remove]),
          ),
        );
    }
    if (upsert.length > 0) {
      await this.db
        .insert(noticeDocuments)
        .values(upsert.map((link) => ({ noticeId, ...link })))
        .onConflictDoUpdate({
          target: [noticeDocuments.noticeId, noticeDocuments.documentId],
          set: {
            kind: excluded(noticeDocuments.kind),
            linkText: excluded(noticeDocuments.linkText),
          },
        });
    }
  }

  async upsertTeamLeads(rows: readonly TeamLeadInsert[]): Promise<void> {
    if (rows.length === 0) {
      return;
    }
    await this.db
      .insert(teamLeads)
      .values([...rows])
      .onConflictDoUpdate({
        target: teamLeads.slug,
        set: {
          name: excluded(teamLeads.name),
          title: excluded(teamLeads.title),
          bio: excluded(teamLeads.bio),
          bankPageUrl: excluded(teamLeads.bankPageUrl),
          photoUrl: excluded(teamLeads.photoUrl),
        },
      });
  }

  async deleteTeamLead(slug: string): Promise<void> {
    await this.db.delete(teamLeads).where(eq(teamLeads.slug, slug));
  }

  async upsertProject(
    row: ProjectInsert,
    documentRows: readonly ProjectDocumentInsert[],
    leads: readonly { readonly slug: string; readonly position: number }[],
  ): Promise<void> {
    // `team_lead_raw` is the Bank's raw string, kept by Pintell's own sync only.
    const { id, ...set } = row;
    await this.db.insert(projects).values(row).onConflictDoUpdate({ target: projects.id, set });
    await this.db.delete(projectDocuments).where(eq(projectDocuments.projectId, id));
    for (const part of chunks(documentRows)) {
      await this.db.insert(projectDocuments).values(part).onConflictDoNothing();
    }
    await this.db.delete(projectTeamLeads).where(eq(projectTeamLeads.projectId, id));
    if (leads.length > 0) {
      await this.db
        .insert(projectTeamLeads)
        .values(
          leads.map((lead) => ({
            projectId: id,
            teamLeadSlug: lead.slug,
            position: lead.position,
          })),
        )
        .onConflictDoNothing();
    }
  }

  async deleteProject(id: string): Promise<void> {
    await this.db.delete(projects).where(eq(projects.id, id));
  }

  async upsertAward(row: AwardInsert, bidders: readonly BidderInsert[]): Promise<void> {
    const { noticeId, ...set } = row;
    await this.db
      .insert(contractAwards)
      .values(row)
      .onConflictDoUpdate({ target: contractAwards.noticeId, set });
    await this.db.delete(awardBidders).where(eq(awardBidders.noticeId, noticeId));
    for (const part of chunks(bidders)) {
      await this.db.insert(awardBidders).values(part);
    }
  }

  async deleteAward(noticeId: string): Promise<void> {
    await this.db.delete(contractAwards).where(eq(contractAwards.noticeId, noticeId));
  }

  async upsertFxRate(row: FxRateInsert): Promise<void> {
    await this.db
      .insert(fxRates)
      .values(row)
      .onConflictDoUpdate({
        target: [fxRates.currency, fxRates.rateDate],
        set: { unitsPerUsd: row.unitsPerUsd, source: row.source, fetchedAt: row.fetchedAt },
      });
  }

  async deleteFxRate(currency: string, date: string): Promise<void> {
    await this.db
      .delete(fxRates)
      .where(and(eq(fxRates.currency, currency), eq(fxRates.rateDate, date)));
  }

  async upsertSanction(row: SanctionInsert): Promise<void> {
    await this.db
      .insert(sanctionsEntries)
      .values(row)
      .onConflictDoUpdate({ target: sanctionsEntries.id, set: updatable(row) });
  }

  async deleteSanction(id: string): Promise<void> {
    await this.db.delete(sanctionsEntries).where(eq(sanctionsEntries.id, id));
  }

  async upsertSyncRun(row: SyncRunInsert): Promise<void> {
    await this.db
      .insert(syncRuns)
      .values(row)
      .onConflictDoUpdate({ target: syncRuns.id, set: updatable(row) });
  }

  async deleteSyncRun(id: string): Promise<void> {
    await this.db.delete(syncRuns).where(eq(syncRuns.id, id));
  }

  async inheritSectors(scope: {
    readonly noticeIds: readonly string[];
    readonly projectIds: readonly string[];
  }): Promise<void> {
    await inheritProjectSectors(this.db, { noticeIds: scope.noticeIds });
    await inheritProjectSectors(this.db, { projectIds: scope.projectIds });
  }

  async saveCursor(position: FeedPosition): Promise<void> {
    const set = {
      cursor: position.cursor,
      cursorMode: position.mode,
      appliedSeq: position.appliedSeq,
      ...(position.caughtUpAt === undefined ? {} : { caughtUpAt: position.caughtUpAt }),
      ...(position.seededAt === undefined ? {} : { seededAt: position.seededAt }),
    };
    await this.db
      .insert(mirrorState)
      .values({ id: MIRROR_FEED_ID, ...set })
      .onConflictDoUpdate({ target: mirrorState.id, set });
  }

  async saveSeed(seed: SeedProgress | null): Promise<void> {
    const set = {
      seedPhase: seed?.phase ?? null,
      seedListCursor: seed?.listCursor ?? null,
      seedHeadCursor: seed?.headCursor ?? null,
      seedHeadSeq: seed?.headSeq ?? null,
      seedSince: seed?.since ?? null,
      seedStartedAt: seed?.startedAt ?? null,
    };
    await this.db
      .insert(mirrorState)
      .values({ id: MIRROR_FEED_ID, ...set })
      .onConflictDoUpdate({ target: mirrorState.id, set });
  }

  writeDiscrepancies(found: readonly Discrepancy[], at: Date): Promise<void> {
    return upsertDiscrepancies(this.db, found, at);
  }
}
