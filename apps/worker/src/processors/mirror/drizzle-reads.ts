import type { Executor } from '@pintell/db';
import {
  awardBidders,
  contractAwards,
  documents,
  fxRates,
  noticeDocuments,
  notices,
  projectDocuments,
  projects,
  projectTeamLeads,
  sanctionsEntries,
  sourceLogos,
  teamLeads,
} from '@pintell/db/schema';
import { and, count, eq, inArray, isNull, sql } from 'drizzle-orm';

import { resolveDocuments } from './document-resolution.js';
import { documentReferences, noticeReferences } from './references.js';
import type {
  DocumentRef,
  LocalAward,
  LocalLink,
  LocalNotice,
  LocalProject,
  LocalTeamLead,
  MirrorReads,
  ResolvedDocument,
} from './store.js';

/** Local state the mirror plans against, read through one executor (a transaction or the pool). */
export class DrizzleMirrorReads implements MirrorReads {
  constructor(protected readonly db: Executor) {}

  async notices(ids: readonly string[]): Promise<ReadonlyMap<string, LocalNotice>> {
    if (ids.length === 0) {
      return new Map();
    }
    const rows = await this.db
      .select({
        id: notices.id,
        provenance: notices.provenance,
        categorySource: notices.categorySource,
        category: notices.category,
        contentChangedAt: notices.contentChangedAt,
        title: notices.title,
        noticeType: notices.noticeType,
        noticeStatus: notices.noticeStatus,
        noticeDate: notices.noticeDate,
        deadlineAt: notices.deadlineAt,
        country: notices.country,
        opportunityKind: notices.opportunityKind,
      })
      .from(notices)
      .where(inArray(notices.id, [...new Set(ids)]));
    return new Map(rows.map((row) => [row.id, row]));
  }

  resolveDocuments(refs: readonly DocumentRef[]): Promise<ReadonlyMap<string, ResolvedDocument>> {
    return resolveDocuments(this.db, refs);
  }

  async documentHoldingUrl(urlHash: string): Promise<string | null> {
    const [row] = await this.db
      .select({ id: documents.id })
      .from(documents)
      .where(and(eq(documents.urlHash, urlHash), isNull(documents.ownerOrganizationId)))
      .limit(1);
    return row?.id ?? null;
  }

  async noticeLinks(noticeId: string): Promise<readonly LocalLink[]> {
    const rows = await this.db
      .select({
        documentId: noticeDocuments.documentId,
        kind: noticeDocuments.kind,
        linkText: noticeDocuments.linkText,
        owner: documents.ownerOrganizationId,
        sourceKey: documents.sourceKey,
        url: documents.url,
        sha256: documents.sha256,
      })
      .from(noticeDocuments)
      .innerJoin(documents, eq(documents.id, noticeDocuments.documentId))
      .where(eq(noticeDocuments.noticeId, noticeId));
    return rows.map((row) => ({
      documentId: row.documentId,
      kind: row.kind,
      linkText: row.linkText,
      // An organization's upload and an operator's console upload are never the feed's.
      removable: row.owner === null && row.sourceKey?.startsWith('console:') !== true,
      label: row.url ?? row.sha256 ?? row.documentId,
    }));
  }

  async noticeReferences(ids: readonly string[]): Promise<ReadonlyMap<string, readonly string[]>> {
    if (ids.length === 0) {
      return new Map();
    }
    const rows = await this.db
      .select({ id: notices.id, tables: noticeReferences() })
      .from(notices)
      .where(inArray(notices.id, [...new Set(ids)]));
    return new Map(rows.map((row) => [row.id, row.tables]));
  }

  async documentReferences(
    ids: readonly string[],
  ): Promise<ReadonlyMap<string, readonly string[]>> {
    if (ids.length === 0) {
      return new Map();
    }
    const rows = await this.db
      .select({ id: documents.id, tables: documentReferences() })
      .from(documents)
      .where(inArray(documents.id, [...new Set(ids)]));
    return new Map(rows.map((row) => [row.id, row.tables]));
  }

  async projects(ids: readonly string[]): Promise<ReadonlyMap<string, LocalProject>> {
    if (ids.length === 0) {
      return new Map();
    }
    const rows = await this.db
      .select({
        id: projects.id,
        name: projects.name,
        status: projects.status,
        country: projects.country,
        closingDate: projects.closingDate,
        teamLeadSlugs: sql<
          string[]
        >`coalesce((select array_agg(${projectTeamLeads.teamLeadSlug}) from ${projectTeamLeads} where ${projectTeamLeads.projectId} = ${projects.id}), '{}')`,
        documentIds: sql<
          string[]
        >`coalesce((select array_agg(${projectDocuments.id}) from ${projectDocuments} where ${projectDocuments.projectId} = ${projects.id}), '{}')`,
      })
      .from(projects)
      .where(inArray(projects.id, [...new Set(ids)]));
    return new Map(rows.map((row) => [row.id, row]));
  }

  async teamLeads(slugs: readonly string[]): Promise<ReadonlyMap<string, LocalTeamLead>> {
    if (slugs.length === 0) {
      return new Map();
    }
    const rows = await this.db
      .select({
        slug: teamLeads.slug,
        name: teamLeads.name,
        title: teamLeads.title,
        enriched: sql<boolean>`(${teamLeads.email} is not null or ${teamLeads.summary} is not null or ${teamLeads.enrichedAt} is not null)`,
      })
      .from(teamLeads)
      .where(inArray(teamLeads.slug, [...new Set(slugs)]));
    return new Map(rows.map((row) => [row.slug, row]));
  }

  async awards(noticeIds: readonly string[]): Promise<ReadonlyMap<string, LocalAward>> {
    if (noticeIds.length === 0) {
      return new Map();
    }
    const rows = await this.db
      .select({
        noticeId: contractAwards.noticeId,
        awardDate: contractAwards.awardDate,
        contractPrice: contractAwards.contractPrice,
        supplierNameKey: contractAwards.supplierNameKey,
        bidders: count(awardBidders.id),
      })
      .from(contractAwards)
      .leftJoin(awardBidders, eq(awardBidders.noticeId, contractAwards.noticeId))
      .where(inArray(contractAwards.noticeId, [...new Set(noticeIds)]))
      .groupBy(contractAwards.noticeId);
    return new Map(rows.map((row) => [row.noticeId, row]));
  }

  async fxRates(ids: readonly string[]): Promise<ReadonlyMap<string, string>> {
    if (ids.length === 0) {
      return new Map();
    }
    const rows = await this.db
      .select({
        id: sql<string>`${fxRates.currency} || ':' || ${fxRates.rateDate}`,
        unitsPerUsd: fxRates.unitsPerUsd,
      })
      .from(fxRates)
      .where(inArray(sql`${fxRates.currency} || ':' || ${fxRates.rateDate}`, [...new Set(ids)]));
    return new Map(rows.map((row) => [row.id, row.unitsPerUsd]));
  }

  async sanctionKeys(keys: readonly string[]): Promise<ReadonlySet<string>> {
    if (keys.length === 0) {
      return new Set();
    }
    const key = sql<string>`${sanctionsEntries.source} || ':' || ${sanctionsEntries.nameKey}`;
    const rows = await this.db
      .selectDistinct({ key })
      .from(sanctionsEntries)
      .where(inArray(key, [...new Set(keys)]));
    return new Set(rows.map((row) => row.key));
  }

  async sourceLogos(): Promise<ReadonlyMap<string, string>> {
    const rows = await this.db
      .select({ source: sourceLogos.source, sha256: sourceLogos.sha256 })
      .from(sourceLogos);
    return new Map(rows.map((row) => [row.source, row.sha256]));
  }
}
