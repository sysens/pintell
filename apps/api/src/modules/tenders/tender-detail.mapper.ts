import {
  type ExtractionState,
  type TenderAward,
  type TenderComplianceSummary,
  type TenderDocumentsSummary,
  tenderFullSchema,
  type TenderPreview,
} from '@pintell/contracts';
import { formHoldsTor, htmlToText } from '@pintell/domain/tenders';
import type { z } from 'zod';

import { toTenderListItem } from '../catalog/notice-list.js';
import { storedOpportunity } from '../catalog/opportunity.js';
import { textOrNull } from '../catalog/wire.js';
import type { ProjectContext } from '../projects/projects.service.js';
import { contactGroups, torInfo } from './tender-contacts.mapper.js';
import type {
  ComplianceCounts,
  DocumentCounts,
  NoticeDetailRow,
} from './tender-detail.repository.js';

/** The contract's excerpt bound: a preview and a meta description, never the body. */
const EXCERPT_CHARS = 600;

/**
 * Everything of the full view that is the same for every member: cached per
 * notice, while the organization's own documents and compliance state are
 * read per request.
 */
export const tenderFullCoreSchema = tenderFullSchema.omit({ documents: true, compliance: true });
export type TenderFullCore = z.infer<typeof tenderFullCoreSchema>;

function summary(row: NoticeDetailRow, now: Date) {
  return {
    ...toTenderListItem(row, now),
    noticeLanguage: textOrNull(row.noticeLanguage, 50),
    excerpt: textOrNull(htmlToText(row.bodyHtml, { maxLength: EXCERPT_CHARS }), EXCERPT_CHARS),
    updatedAt: row.updatedAt.toISOString(),
    lastSyncedAt: row.lastSyncedAt.toISOString(),
  };
}

/** What anonymous visitors and unconfirmed organizations see (public, edge-cacheable). */
export function toTenderPreview(row: NoticeDetailRow, now: Date): TenderPreview {
  return { ...summary(row, now), access: 'preview' };
}

export function toTenderFullCore(
  row: NoticeDetailRow,
  now: Date,
  project: ProjectContext | null,
  award: TenderAward | null,
): TenderFullCore {
  // Link targets are kept so a TOR linked as words is still found (L-17).
  const bodyText = htmlToText(row.bodyHtml, { keepLinkTargets: true });
  const confidence = row.categoryConfidence;
  const opportunity = storedOpportunity(row.opportunity);
  return {
    ...summary(row, now),
    access: 'full',
    bodyHtml: row.bodyHtml ?? '',
    classification: {
      source: row.categorySource,
      confidence:
        confidence === null || !Number.isFinite(confidence)
          ? null
          : Math.min(1, Math.max(0, confidence)),
      rationale: textOrNull(row.categoryRationale),
      updatedAt: row.categoryUpdatedAt?.toISOString() ?? null,
    },
    contacts: contactGroups(row, bodyText, project),
    tor: torInfo(bodyText, formHoldsTor(opportunity?.terms ?? null)),
    sectorLabels: [...row.sectorLabels],
    opportunity,
    project: project?.summary ?? null,
    award,
  };
}

export function toDocumentsSummary(
  counts: DocumentCounts,
  projectDocuments: number,
): TenderDocumentsSummary {
  return {
    projectDocuments,
    mirrored: counts.mirrored,
    readable: counts.readable,
    uploadedByOrganization: counts.uploaded,
    canExtract: counts.readable > 0,
  };
}

/** A degraded pass stored what its other layers read: done, not failed. */
const RUN_STATES = { running: 'running', ok: 'done', degraded: 'done', failed: 'failed' } as const;

export function toComplianceSummary(counts: ComplianceCounts): TenderComplianceSummary {
  const state: ExtractionState = counts.runStatus === null ? 'none' : RUN_STATES[counts.runStatus];
  return {
    state,
    requirements: counts.requirements,
    expertPositions: counts.expertPositions,
  };
}
