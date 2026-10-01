import { z } from 'zod';

import { extractionStateSchema } from '../../enums/product.js';
import { categorySourceSchema } from '../../enums/tenders.js';
import { opportunityDetailsSchema } from '../../opportunity/details.js';
import { isoDateTimeSchema } from '../common.js';
import { tenderAwardSchema } from './awards.js';
import { contactGroupSchema, torInfoSchema } from './contacts.js';
import { tenderListItemSchema } from './list.js';
import { projectSummarySchema } from './projects.js';

const countSchema = z.number().int().nonnegative();

/** Fields every visitor sees, signed in or not (public, edge-cached, indexed by search engines). */
const tenderSummaryShape = {
  ...tenderListItemSchema.shape,
  noticeLanguage: z.string().nullable(),
  /** Plain-text opening of the notice, for previews and meta descriptions. */
  excerpt: z.string().max(600).nullable(),
  updatedAt: isoDateTimeSchema,
  lastSyncedAt: isoDateTimeSchema,
};

/** Who decided the category, and why — shown to members beside the category chip. */
export const tenderClassificationSchema = z.object({
  source: categorySourceSchema.nullable(),
  confidence: z.number().min(0).max(1).nullable(),
  rationale: z.string().nullable(),
  updatedAt: isoDateTimeSchema.nullable(),
});
export type TenderClassification = z.infer<typeof tenderClassificationSchema>;

/** What is held for the notice, so the page can offer uploads where nothing readable exists. */
export const tenderDocumentsSummarySchema = z.object({
  projectDocuments: countSchema,
  mirrored: countSchema,
  readable: countSchema,
  /** Private uploads of the viewer's organization. */
  uploadedByOrganization: countSchema,
  /** Whether requirements can be read from what is held. */
  canExtract: z.boolean(),
});
export type TenderDocumentsSummary = z.infer<typeof tenderDocumentsSummarySchema>;

/** Where the compliance pipeline stands for this notice (tab badges on the detail page). */
export const tenderComplianceSummarySchema = z.object({
  state: extractionStateSchema,
  requirements: countSchema,
  expertPositions: countSchema,
});
export type TenderComplianceSummary = z.infer<typeof tenderComplianceSummarySchema>;

/** Anonymous visitors, and members whose organization is not confirmed yet. */
export const tenderPreviewSchema = z.object({
  ...tenderSummaryShape,
  access: z.literal('preview'),
});
export type TenderPreview = z.infer<typeof tenderPreviewSchema>;

/** Confirmed members. */
export const tenderFullSchema = z.object({
  ...tenderSummaryShape,
  access: z.literal('full'),
  /** Sanitised server-side; still rendered through the shared SafeHtml component. */
  bodyHtml: z.string(),
  classification: tenderClassificationSchema,
  contacts: z.array(contactGroupSchema),
  tor: torInfoSchema,
  /** The bank's own sector labels behind `sectors`, as it spells them. */
  sectorLabels: z.array(z.string()),
  /**
   * The structured facts the bank's own forms state (submission, cost estimate,
   * evaluation, key positions, how to apply). Null for a notice not read with
   * the opportunity model yet; every fact in it comes from the source, none
   * from extraction.
   */
  opportunity: opportunityDetailsSchema.nullable(),
  /** Null when the notice names no project or the project is not mirrored yet. */
  project: projectSummarySchema.nullable(),
  /** Present on contract award notices once the body has been parsed. */
  award: tenderAwardSchema.nullable(),
  documents: tenderDocumentsSummarySchema,
  compliance: tenderComplianceSummarySchema,
});
export type TenderFull = z.infer<typeof tenderFullSchema>;

/** `GET /v1/tenders/:id` — branch on `access` before reading member-only fields. */
export const tenderDetailSchema = z.discriminatedUnion('access', [
  tenderPreviewSchema,
  tenderFullSchema,
]);
export type TenderDetail = z.infer<typeof tenderDetailSchema>;
