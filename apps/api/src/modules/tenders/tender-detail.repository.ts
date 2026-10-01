import { Injectable } from '@nestjs/common';
import type { CategorySource, ExtractionRunStatus, OpportunityDetails } from '@pintell/contracts';
import type { DatabaseHandle } from '@pintell/db';
import {
  documents,
  expertPositions,
  extractionRuns,
  noticeDocuments,
  notices,
  projects,
  requirements,
} from '@pintell/db/schema';
import { eq, type SQL, sql } from 'drizzle-orm';

import { InjectDatabase } from '../../infrastructure/database/database.module.js';
import { noticeListColumns, type NoticeListRow } from '../catalog/notice-list.js';

export interface NoticeDetailRow extends NoticeListRow {
  readonly noticeLanguage: string | null;
  readonly bodyHtml: string | null;
  readonly updatedAt: Date;
  readonly lastSyncedAt: Date;
  readonly categorySource: CategorySource | null;
  readonly categoryConfidence: number | null;
  readonly categoryRationale: string | null;
  readonly categoryUpdatedAt: Date | null;
  readonly contactName: string | null;
  readonly contactOrganization: string | null;
  readonly contactEmail: string | null;
  readonly contactPhone: string | null;
  readonly contactAddress: string | null;
  readonly contactCountry: string | null;
  readonly sectorLabels: readonly string[];
  readonly opportunity: OpportunityDetails | null;
}

export interface DocumentCounts {
  readonly mirrored: number;
  readonly uploaded: number;
  readonly readable: number;
}

export interface ComplianceCounts {
  readonly runStatus: ExtractionRunStatus | null;
  readonly requirements: number;
  readonly expertPositions: number;
}

/**
 * Rows extracted from what this organization may see: the public notice and
 * mirrored documents (no owner), or its own private uploads — never another
 * organization's (legacy Q13, decision R6).
 */
function visibleTo(owner: SQL, organizationId: string): SQL {
  return sql`(${owner} is null or ${owner} = ${organizationId})`;
}

@Injectable()
export class TenderDetailRepository {
  constructor(@InjectDatabase() private readonly database: DatabaseHandle) {}

  async find(noticeId: string): Promise<NoticeDetailRow | null> {
    const [row] = await this.database.db
      .select({
        ...noticeListColumns,
        noticeLanguage: notices.noticeLanguage,
        bodyHtml: notices.bodyHtml,
        updatedAt: notices.updatedAt,
        lastSyncedAt: notices.lastSyncedAt,
        categorySource: notices.categorySource,
        categoryConfidence: notices.categoryConfidence,
        categoryRationale: notices.categoryRationale,
        categoryUpdatedAt: notices.categoryUpdatedAt,
        contactName: notices.contactName,
        contactOrganization: notices.contactOrganization,
        contactEmail: notices.contactEmail,
        contactPhone: notices.contactPhone,
        contactAddress: notices.contactAddress,
        contactCountry: notices.contactCountry,
        sectorLabels: notices.sectorLabels,
        opportunity: notices.opportunity,
      })
      .from(notices)
      .leftJoin(projects, eq(projects.id, notices.projectId))
      .where(eq(notices.id, noticeId))
      .limit(1);
    return row ?? null;
  }

  /** What is held for the notice and visible to the organization, in one aggregate. */
  async documentCounts(noticeId: string, organizationId: string): Promise<DocumentCounts> {
    const [row] = await this.database.db
      .select({
        mirrored: sql<number>`(count(*) filter (where ${documents.ownerOrganizationId} is null))::int`,
        uploaded: sql<number>`(count(*) filter (where ${documents.ownerOrganizationId} = ${organizationId}))::int`,
        readable: sql<number>`(count(*) filter (where ${documents.status} = 'fetched' and ${documents.textChars} > 0))::int`,
      })
      .from(noticeDocuments)
      .innerJoin(documents, eq(documents.id, noticeDocuments.documentId))
      .where(
        sql`${noticeDocuments.noticeId} = ${noticeId} and ${visibleTo(sql`${documents.ownerOrganizationId}`, organizationId)}`,
      );
    return row ?? { mirrored: 0, uploaded: 0, readable: 0 };
  }

  /**
   * Tab badges: the latest visible run's status and the rows a vendor would
   * be shown — verified quotes only, review-rejected rows excluded, counted
   * once per requirement key / position title as the display collapses them.
   */
  async complianceCounts(noticeId: string, organizationId: string): Promise<ComplianceCounts> {
    const [row] = await this.database.db
      .select({
        runStatus: sql<ExtractionRunStatus | null>`(select ${extractionRuns.status} from ${extractionRuns} where ${extractionRuns.noticeId} = ${noticeId} and ${visibleTo(sql`${extractionRuns.ownerOrganizationId}`, organizationId)} order by ${extractionRuns.createdAt} desc limit 1)`,
        requirements: sql<number>`(select count(distinct ${requirements.key})::int from ${requirements} where ${requirements.noticeId} = ${noticeId} and ${requirements.grounding} = 'verified' and ${requirements.reviewStatus} <> 'rejected' and ${visibleTo(sql`${requirements.ownerOrganizationId}`, organizationId)})`,
        expertPositions: sql<number>`(select count(distinct lower(${expertPositions.title}))::int from ${expertPositions} where ${expertPositions.noticeId} = ${noticeId} and ${expertPositions.grounding} = 'verified' and ${visibleTo(sql`${expertPositions.ownerOrganizationId}`, organizationId)})`,
      })
      .from(sql`(select 1) as one`);
    return row ?? { runStatus: null, requirements: 0, expertPositions: 0 };
  }
}
