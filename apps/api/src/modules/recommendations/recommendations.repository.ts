import { Injectable } from '@nestjs/common';
import type { ConsultingAudience, TenderCategory } from '@pintell/contracts';
import { type DatabaseHandle, noticeRadarLevel } from '@pintell/db';
import {
  documents,
  extractionRuns,
  isOpenOpportunity,
  matchScores,
  noticeDocuments,
  notices,
  projects,
  requirements,
} from '@pintell/db/schema';
import {
  and,
  arrayOverlaps,
  asc,
  desc,
  eq,
  gte,
  inArray,
  isNull,
  lte,
  or,
  type SQL,
  sql,
} from 'drizzle-orm';

import { InjectDatabase } from '../../infrastructure/database/database.module.js';
import type { StoredRequirement } from '../compliance/requirements.repository.js';
import { ownedBy, requirementSourceKind } from '../compliance/requirements.repository.js';
import type { NoticeListRow } from '../catalog/notice-list.js';

export interface ScoredRow extends NoticeListRow {
  readonly matchScore: number;
  readonly hardEligibilityPass: boolean | null;
}

/** A candidate scored on the fly: its list row already carries the budget a match score reads. */
export type CandidateRow = NoticeListRow;

export type NoticeRequirement = StoredRequirement & { readonly noticeId: string };

const listColumns = {
  id: notices.id,
  source: notices.source,
  funderName: notices.funderName,
  provenance: notices.provenance,
  noticeType: notices.noticeType,
  noticeStatus: notices.noticeStatus,
  title: notices.title,
  country: notices.country,
  countries: notices.countries,
  projectId: notices.projectId,
  projectName: notices.projectName,
  bidReference: notices.bidReference,
  procurementMethodCode: notices.procurementMethodCode,
  procurementMethodName: notices.procurementMethodName,
  category: notices.category,
  subcategory: notices.subcategory,
  audience: notices.consultingAudience,
  kind: notices.opportunityKind,
  sectors: notices.sectors,
  estimatedValue: notices.estimatedValue,
  currency: notices.currency,
  budgetType: notices.budgetType,
  noticeDate: notices.noticeDate,
  plannedOpeningDate: notices.plannedOpeningDate,
  deadlineAt: notices.deadlineAt,
  deadlineDate: notices.deadlineDate,
  deadlineTimeRaw: notices.deadlineTimeRaw,
  deadlineTimeZone: notices.deadlineTimeZone,
  deadlinePrecision: notices.deadlinePrecision,
  contactWebUrl: notices.contactWebUrl,
  sourceUrl: notices.sourceUrl,
  regionLabel: notices.regionLabel,
  projectAmountUsd: projects.totalAmountUsd,
  // A readable public document; uploads never count (they are someone's private copy).
  hasDocuments: sql<boolean>`exists (select 1 from ${noticeDocuments} inner join ${documents} on ${documents.id} = ${noticeDocuments.documentId} where ${noticeDocuments.noticeId} = ${notices.id} and ${documents.status} = 'fetched' and ${documents.ownerOrganizationId} is null)`,
  radarLevel: noticeRadarLevel(),
};

/** Open for bids now and already published: the public feed's predicates. */
function openOpportunity(now: Date): SQL | undefined {
  const today = now.toISOString().slice(0, 10);
  return and(
    isOpenOpportunity(now),
    or(isNull(notices.noticeDate), lte(notices.noticeDate, today)),
  );
}

/** Consulting notices for one audience (`individual` for an expert account); absent, no bound. */
function forAudience(audience: ConsultingAudience | undefined): SQL | undefined {
  return audience === undefined ? undefined : eq(notices.consultingAudience, audience);
}

function scoredBy(organizationId: string): SQL {
  return sql`exists (select 1 from ${matchScores} where ${matchScores.noticeId} = ${notices.id} and ${matchScores.organizationId} = ${organizationId})`;
}

@Injectable()
export class RecommendationsRepository {
  constructor(@InjectDatabase() private readonly database: DatabaseHandle) {}

  /** Open tenders already scored for the organization, best first; `total` before paging. */
  async scored(
    organizationId: string,
    now: Date,
    options: {
      readonly minScore: number;
      readonly limit: number;
      readonly offset: number;
      readonly audience?: ConsultingAudience | undefined;
    },
  ): Promise<{ rows: ScoredRow[]; total: number }> {
    const rows = await this.database.db
      .select({
        ...listColumns,
        matchScore: matchScores.score,
        hardEligibilityPass: matchScores.hardEligibilityPass,
        total: sql<number>`count(*) over ()`.mapWith(Number),
      })
      .from(matchScores)
      .innerJoin(notices, eq(notices.id, matchScores.noticeId))
      .leftJoin(projects, eq(projects.id, notices.projectId))
      .where(
        and(
          eq(matchScores.organizationId, organizationId),
          gte(matchScores.score, options.minScore),
          openOpportunity(now),
          forAudience(options.audience),
        ),
      )
      .orderBy(desc(matchScores.score), asc(notices.deadlineAt), asc(notices.id))
      .limit(options.limit)
      .offset(options.offset);
    return { rows, total: rows[0]?.total ?? 0 };
  }

  /**
   * Open tenders without a score yet, most promising first: the organization's
   * sectors, then its countries, then the soonest deadline. Bounded by `limit`
   * — this feeds an on-the-fly computation in the request path.
   */
  candidates(
    organizationId: string,
    now: Date,
    profile: { readonly sectors: readonly TenderCategory[]; readonly countries: readonly string[] },
    limit: number,
    audience?: ConsultingAudience,
  ): Promise<CandidateRow[]> {
    // An empty profile adds no key: a bare `0` in ORDER BY is read as column position 0.
    const hits = [
      ...(profile.sectors.length === 0
        ? []
        : [sql`case when ${inArray(notices.category, [...profile.sectors])} then 1 else 0 end`]),
      ...(profile.countries.length === 0
        ? []
        : [
            sql`case when ${arrayOverlaps(notices.countries, [...profile.countries])} then 1 else 0 end`,
          ]),
    ];
    return this.database.db
      .select(listColumns)
      .from(notices)
      .leftJoin(projects, eq(projects.id, notices.projectId))
      .where(and(openOpportunity(now), sql`not ${scoredBy(organizationId)}`, forAudience(audience)))
      .orderBy(...hits.map((hit) => desc(hit)), asc(notices.deadlineAt), asc(notices.id))
      .limit(limit);
  }

  /** Every requirement row the organization may see on these notices, for on-the-fly assessments. */
  requirements(noticeIds: readonly string[], organizationId: string): Promise<NoticeRequirement[]> {
    if (noticeIds.length === 0) {
      return Promise.resolve([]);
    }
    return this.database.db
      .select({
        noticeId: requirements.noticeId,
        id: requirements.id,
        key: requirements.key,
        criterionId: requirements.criterionId,
        label: requirements.label,
        labelUz: requirements.labelUz,
        labelRu: requirements.labelRu,
        expression: requirements.expression,
        appliesTo: requirements.appliesTo,
        isMandatory: requirements.isMandatory,
        importance: requirements.importance,
        confidence: requirements.confidence,
        tier: requirements.tier,
        ambiguityFlags: requirements.ambiguityFlags,
        reviewStatus: requirements.reviewStatus,
        layer: requirements.layer,
        grounding: requirements.grounding,
        evidenceQuote: requirements.evidenceQuote,
        sourceDocumentId: requirements.sourceDocumentId,
        scanCheck: requirements.scanCheck,
        sourceKind: requirementSourceKind,
        ownerOrganizationId: requirements.ownerOrganizationId,
        runCreatedAt:
          sql<Date>`coalesce(${extractionRuns.createdAt}, ${requirements.createdAt})`.mapWith(
            (value: string | Date) => new Date(value),
          ),
      })
      .from(requirements)
      .leftJoin(extractionRuns, eq(extractionRuns.id, requirements.runId))
      .where(
        and(
          inArray(requirements.noticeId, [...noticeIds]),
          ownedBy(requirements.ownerOrganizationId, organizationId),
        ),
      );
  }
}
