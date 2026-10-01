import { Injectable } from '@nestjs/common';
import type {
  DocumentFormat,
  DocumentKind,
  ExpressionNode,
  ExtractionLayer,
  Grounding,
  ReviewStatus,
} from '@pintell/contracts';
import { type DatabaseHandle, requirementSourceKind } from '@pintell/db';
import {
  documentSpans,
  documents,
  documentTexts,
  extractionRuns,
  noticeDocuments,
  notices,
  requirements,
} from '@pintell/db/schema';
import { SPAN_INDEX_LIMITS, type SpanLine } from '@pintell/domain/compliance';
import { and, asc, eq, inArray, lte, ne, sql } from 'drizzle-orm';

import { InjectDatabase } from '../../infrastructure/database/database.module.js';
import { visibleDocument } from '../documents/document-states.repository.js';

/**
 * Characters of one document's text read for the viewer. Candidates are
 * canonicalised per request, so this bounds the work; the extractor already
 * caps stored text, and a quote beyond this point simply has no highlight.
 */
export const VIEWER_TEXT_CHARS = 500_000;

export interface ViewerNotice {
  readonly title: string | null;
  readonly projectName: string | null;
  readonly bodyHtml: string | null;
}

/** A stored requirement with what the shared selection needs to pick the rows a vendor is shown. */
export interface ViewerRequirement {
  readonly id: string;
  readonly key: string;
  readonly evidenceQuote: string;
  readonly layer: ExtractionLayer;
  readonly importance: string;
  readonly isMandatory: boolean;
  readonly grounding: Grounding;
  readonly runCreatedAt: Date;
  /** Typed by the column, but JSONB: validated again by the selection. */
  readonly expression: ExpressionNode;
  readonly reviewStatus: ReviewStatus;
  readonly sourceKind: DocumentKind | null;
}

export interface ViewerDocument {
  readonly id: string;
  readonly kind: DocumentKind;
  readonly url: string | null;
  readonly format: DocumentFormat | null;
  readonly hasTextLayer: boolean | null;
  readonly title: string | null;
  readonly filename: string | null;
  readonly ownerOrganizationId: string | null;
}

@Injectable()
export class SourceViewerRepository {
  constructor(@InjectDatabase() private readonly database: DatabaseHandle) {}

  async notice(noticeId: string): Promise<ViewerNotice | null> {
    const [row] = await this.database.db
      .select({
        title: notices.title,
        projectName: notices.projectName,
        bodyHtml: notices.bodyHtml,
      })
      .from(notices)
      .where(eq(notices.id, noticeId))
      .limit(1);
    return row ?? null;
  }

  /**
   * The requirements a vendor of this organization may be shown: verified
   * quotes only, never review-rejected, and public or extracted from this
   * organization's own uploads (`requirements_notice_key_idx`).
   */
  requirements(noticeId: string, organizationId: string): Promise<ViewerRequirement[]> {
    return this.database.db
      .select({
        id: requirements.id,
        key: requirements.key,
        evidenceQuote: requirements.evidenceQuote,
        layer: requirements.layer,
        importance: requirements.importance,
        isMandatory: requirements.isMandatory,
        grounding: requirements.grounding,
        expression: requirements.expression,
        reviewStatus: requirements.reviewStatus,
        sourceKind: requirementSourceKind,
        runCreatedAt:
          sql<Date>`coalesce(${extractionRuns.createdAt}, ${requirements.createdAt})`.mapWith(
            requirements.createdAt,
          ),
      })
      .from(requirements)
      .leftJoin(extractionRuns, eq(extractionRuns.id, requirements.runId))
      .where(
        and(
          eq(requirements.noticeId, noticeId),
          eq(requirements.grounding, 'verified'),
          ne(requirements.reviewStatus, 'rejected'),
          sql`(${requirements.ownerOrganizationId} is null or ${requirements.ownerOrganizationId} = ${organizationId})`,
        ),
      );
  }

  /** Readable documents linked to the notice and visible to the organization. */
  documents(noticeId: string, organizationId: string): Promise<ViewerDocument[]> {
    return this.database.db
      .select({
        id: documents.id,
        kind: documents.kind,
        url: documents.url,
        format: documents.format,
        hasTextLayer: documents.hasTextLayer,
        title: documents.title,
        filename: documents.filename,
        ownerOrganizationId: documents.ownerOrganizationId,
      })
      .from(noticeDocuments)
      .innerJoin(documents, eq(documents.id, noticeDocuments.documentId))
      .innerJoin(documentTexts, eq(documentTexts.documentId, documents.id))
      .where(
        and(
          eq(noticeDocuments.noticeId, noticeId),
          eq(documents.status, 'fetched'),
          visibleDocument(organizationId),
        ),
      );
  }

  /** Texts of the chosen candidates only, each cut at `VIEWER_TEXT_CHARS`. */
  async texts(documentIds: readonly string[]): Promise<Map<string, string>> {
    if (documentIds.length === 0) {
      return new Map();
    }
    const rows = await this.database.db
      .select({
        documentId: documentTexts.documentId,
        text: sql<string>`left(${documentTexts.text}, ${sql.raw(String(VIEWER_TEXT_CHARS))})`,
      })
      .from(documentTexts)
      .where(inArray(documentTexts.documentId, [...documentIds]));
    return new Map(rows.map((row) => [row.documentId, row.text]));
  }

  /** A PDF's line index in reading order, within the viewer's indexing bounds. */
  async spans(documentId: string): Promise<SpanLine[]> {
    const rows = await this.database.db
      .select({
        spanId: documentSpans.spanId,
        page: documentSpans.page,
        order: documentSpans.ordinal,
        text: documentSpans.text,
        x0: documentSpans.x0,
        top: documentSpans.top,
        x1: documentSpans.x1,
        bottom: documentSpans.bottom,
        pageWidth: documentSpans.pageWidth,
        pageHeight: documentSpans.pageHeight,
      })
      .from(documentSpans)
      .where(
        and(
          eq(documentSpans.documentId, documentId),
          lte(documentSpans.page, SPAN_INDEX_LIMITS.maxPages),
        ),
      )
      .orderBy(asc(documentSpans.ordinal))
      .limit(SPAN_INDEX_LIMITS.maxLines);
    return rows;
  }
}
