import { Injectable } from '@nestjs/common';
import type {
  AmbiguityFlag,
  AppliesTo,
  ConsultingAudience,
  ConsultingSubcategory,
  DocumentKind,
  ExpressionNode,
  ExtractionLayer,
  ExtractionProgress,
  Grounding,
  Importance,
  NoticeSource,
  RequirementTier,
  ReviewStatus,
  ScanCheck,
  TenderCategory,
  TenderRulesDraft,
} from '@pintell/contracts';
import { type DatabaseHandle, linkedDocumentKind, requirementSourceKind } from '@pintell/db';
import { formHoldsTor } from '@pintell/domain/tenders';
import {
  documents,
  extractionRuns,
  noticeDocuments,
  notices,
  noticeTenderRules,
  requirements,
} from '@pintell/db/schema';
import { and, type Column, desc, eq, gt, type SQL, sql } from 'drizzle-orm';

import { InjectDatabase } from '../../infrastructure/database/database.module.js';
import { storedOpportunity } from '../catalog/opportunity.js';

/** The notice columns the compliance endpoints read. */
export interface NoticeFacts {
  readonly id: string;
  readonly title: string | null;
  readonly category: TenderCategory;
  readonly subcategory: ConsultingSubcategory | null;
  readonly audience: ConsultingAudience | null;
  readonly country: string | null;
  readonly countries: readonly string[];
  /** Decimal string, as `numeric` reads back. */
  readonly estimatedValue: string | null;
  readonly currency: string | null;
  readonly hasBody: boolean;
  /** The bank's own form carries the ToR (a ToR tab of its notice page). */
  readonly torInForm: boolean;
  /** `YYYY-MM-DD`: "the last N years" of a criterion end before this year. */
  readonly publishedOn: string | null;
  /** The bank whose rules govern eligibility and registration (the system gates). */
  readonly source: NoticeSource;
  readonly deadlineAt: Date | null;
  /** The selection's own rules (JV, one EOI, languages); null when none was read. */
  readonly tenderRules: TenderRulesDraft | null;
}

type TenderRulesRow = typeof noticeTenderRules.$inferSelect;

function rulesOf(row: TenderRulesRow | null): TenderRulesDraft | null {
  if (row === null) {
    return null;
  }
  return {
    selectionMethod: row.selectionMethod,
    submissionLanguages: row.submissionLanguages,
    jvAllowed: row.jvAllowed,
    jvEvaluation: row.jvEvaluation,
    subconsultantExperienceCounted: row.subconsultantExperienceCounted,
    oneEoiPerFirm: row.oneEoiPerFirm,
    keyExpertsEvaluatedAtShortlist: row.keyExpertsEvaluatedAtShortlist,
    ambiguityFlags: row.ambiguityFlags,
    evidenceQuotes: row.evidenceQuotes,
  };
}

/** One stored requirement the organization may see, before display selection. */
export interface StoredRequirement {
  readonly id: string;
  readonly key: string;
  /** The criterion's stable identity: the vendor's answers are keyed by it, not by `id`. */
  readonly criterionId: string;
  readonly label: string;
  readonly labelUz: string;
  readonly labelRu: string;
  /** Typed by the column, but JSONB: validated again before anything reads it. */
  readonly expression: ExpressionNode;
  readonly appliesTo: AppliesTo;
  readonly isMandatory: boolean;
  readonly importance: Importance;
  readonly confidence: number;
  /** Gate, minimum, graded or strategic; null where the reading did not say. */
  readonly tier: RequirementTier | null;
  /** What the tender's wording leaves open: such a criterion is asked, not decided. */
  readonly ambiguityFlags: readonly AmbiguityFlag[];
  readonly reviewStatus: ReviewStatus;
  readonly layer: ExtractionLayer;
  readonly grounding: Grounding;
  readonly evidenceQuote: string;
  readonly sourceDocumentId: string | null;
  /** What a second reading of a scan says of the quote; null when it is no scan's. */
  readonly scanCheck: ScanCheck | null;
  /** The kind of that document as the notice links it; null for the notice body. */
  readonly sourceKind: DocumentKind | null;
  readonly ownerOrganizationId: string | null;
  /** When the run that produced the row started; the row's own time when the run is gone. */
  readonly runCreatedAt: Date;
}

/**
 * Rows extracted from public sources, or from this organization's own private
 * uploads — never another organization's (legacy leak Q13). Every extracted
 * table carries the same `owner_organization_id` column.
 */
export function ownedBy(column: Column, organizationId: string): SQL {
  return sql`(${column} is null or ${column} = ${organizationId})`;
}

/** The link's own kind when the notice named one, else the document's (as extraction reads it). */
const linkedKind = linkedDocumentKind;

/** Shared with the worker's cached scores (`@pintell/db`), so both filter the same rows. */
export { requirementSourceKind };

const runCreatedAt =
  sql<Date>`coalesce(${extractionRuns.createdAt}, ${requirements.createdAt})`.mapWith(
    (value: string | Date) => new Date(value),
  );

@Injectable()
export class RequirementsRepository {
  constructor(@InjectDatabase() private readonly database: DatabaseHandle) {}

  async notice(noticeId: string): Promise<NoticeFacts | null> {
    const [row] = await this.database.db
      .select({
        id: notices.id,
        title: notices.title,
        category: notices.category,
        subcategory: notices.subcategory,
        audience: notices.consultingAudience,
        country: notices.country,
        countries: notices.countries,
        estimatedValue: notices.estimatedValue,
        currency: notices.currency,
        hasBody: sql<boolean>`coalesce(length(${notices.bodyHtml}), 0) > 0`,
        publishedOn: notices.noticeDate,
        source: notices.source,
        deadlineAt: notices.deadlineAt,
        opportunity: notices.opportunity,
        rules: noticeTenderRules,
      })
      .from(notices)
      .leftJoin(noticeTenderRules, eq(noticeTenderRules.noticeId, notices.id))
      .where(eq(notices.id, noticeId))
      .limit(1);
    if (row === undefined) {
      return null;
    }
    const { opportunity, rules, ...facts } = row;
    return {
      ...facts,
      tenderRules: rulesOf(rules),
      torInForm: formHoldsTor(storedOpportunity(opportunity)?.terms ?? null),
    };
  }

  requirements(noticeId: string, organizationId: string): Promise<StoredRequirement[]> {
    return this.database.db
      .select({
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
        runCreatedAt,
      })
      .from(requirements)
      .leftJoin(extractionRuns, eq(extractionRuns.id, requirements.runId))
      .where(
        and(
          eq(requirements.noticeId, noticeId),
          ownedBy(requirements.ownerOrganizationId, organizationId),
        ),
      );
  }

  /**
   * The newest extraction run this organization can see; `none` before the
   * first one. A summary call is not an extraction and never counts as the latest.
   */
  async extraction(noticeId: string, organizationId: string): Promise<ExtractionProgress> {
    const [run] = await this.database.db
      .select({
        status: extractionRuns.status,
        layers: extractionRuns.layers,
        createdAt: extractionRuns.createdAt,
        finishedAt: extractionRuns.finishedAt,
      })
      .from(extractionRuns)
      .where(
        and(
          eq(extractionRuns.noticeId, noticeId),
          ownedBy(extractionRuns.ownerOrganizationId, organizationId),
          eq(extractionRuns.purpose, 'extraction'),
        ),
      )
      .orderBy(desc(extractionRuns.createdAt))
      .limit(1);
    if (run === undefined) {
      return { state: 'none', layers: [], lastRunAt: null };
    }
    // A degraded pass stored what its other layers read: done, not failed.
    const state = run.status === 'ok' || run.status === 'degraded' ? 'done' : run.status;
    return {
      state,
      layers: run.layers,
      lastRunAt: (run.finishedAt ?? run.createdAt).toISOString(),
    };
  }

  /** The kinds of the readable documents the notice links (public, or this organization's own). */
  async readableKinds(noticeId: string, organizationId: string): Promise<DocumentKind[]> {
    const rows = await this.database.db
      .selectDistinct({ kind: linkedKind })
      .from(noticeDocuments)
      .innerJoin(documents, eq(documents.id, noticeDocuments.documentId))
      .where(
        and(
          eq(noticeDocuments.noticeId, noticeId),
          eq(documents.status, 'fetched'),
          gt(documents.textChars, 0),
          ownedBy(documents.ownerOrganizationId, organizationId),
        ),
      );
    return rows.map((row) => row.kind);
  }

  /** A readable source exists: the notice body, or a fetched document it links (public or ours). */
  async canExtract(notice: NoticeFacts, organizationId: string): Promise<boolean> {
    if (notice.hasBody) {
      return true;
    }
    const [row] = await this.database.db
      .select({ id: documents.id })
      .from(noticeDocuments)
      .innerJoin(documents, eq(documents.id, noticeDocuments.documentId))
      .where(
        and(
          eq(noticeDocuments.noticeId, notice.id),
          eq(documents.status, 'fetched'),
          gt(documents.textChars, 0),
          ownedBy(documents.ownerOrganizationId, organizationId),
        ),
      )
      .limit(1);
    return row !== undefined;
  }
}
