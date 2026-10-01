import { z } from 'zod';

import { sectorSchema } from '../../enums/opportunity.js';
import { noticeSourceSchema } from '../../enums/tenders.js';
import { moneySchema } from '../../primitives/money.js';
import {
  countrySchema,
  httpUrlSchema,
  isoDateSchema,
  isoDateTimeSchema,
  projectIdSchema,
  slugSchema,
} from '../common.js';
import { tenderListItemSchema } from './list.js';

/** A document the Bank publishes on the project page (PAD, ESMF, procurement plan…). */
export const projectDocumentSchema = z.object({
  id: z.string().min(1).max(128),
  title: z.string(),
  type: z.string().nullable(),
  date: isoDateSchema.nullable(),
  language: z.string().nullable(),
  pdfUrl: httpUrlSchema.nullable(),
  textUrl: httpUrlSchema.nullable(),
  pageUrl: httpUrlSchema.nullable(),
});
export type ProjectDocument = z.infer<typeof projectDocumentSchema>;

/** The project's Environmental and Social Review Summary, when one is published. */
export const esrsSummarySchema = z.object({
  title: z.string(),
  reportNo: z.string().nullable(),
  date: isoDateSchema.nullable(),
  pdfUrl: httpUrlSchema.nullable(),
  pageUrl: httpUrlSchema.nullable(),
});
export type EsrsSummary = z.infer<typeof esrsSummarySchema>;

/** A Bank staff member accountable for the project. */
export const teamLeadRefSchema = z.object({
  name: z.string(),
  /** Profile page; null until the staff page has been read. */
  slug: slugSchema.nullable(),
});
export type TeamLeadRef = z.infer<typeof teamLeadRefSchema>;

/** The parent project of a notice, as mirrored from its bank (World Bank projects API, ADB IATI). */
export const projectSummarySchema = z.object({
  id: projectIdSchema,
  source: noticeSourceSchema,
  name: z.string(),
  description: z.string().nullable(),
  country: countrySchema.nullable(),
  status: z.string().nullable(),
  lendingInstrument: z.string().nullable(),
  implementingAgency: z.string().nullable(),
  teamLeads: z.array(teamLeadRefSchema),
  sectors: z.array(z.string()),
  /** Pintell sector keys mapped from `sectors`. */
  sectorKeys: z.array(sectorSchema),
  themes: z.array(z.string()),
  /** The address the bank publishes for questions about the project (ADB's project officer). */
  contactEmail: z.string().max(320).nullable(),
  totalAmount: moneySchema.nullable(),
  commitmentAmount: moneySchema.nullable(),
  boardApprovalDate: isoDateSchema.nullable(),
  closingDate: isoDateSchema.nullable(),
  documentsCount: z.number().int().nonnegative(),
  projectUrl: httpUrlSchema.nullable(),
  esrs: esrsSummarySchema.nullable(),
  fetchedAt: isoDateTimeSchema.nullable(),
});
export type ProjectSummary = z.infer<typeof projectSummarySchema>;

/**
 * A project that is not mirrored yet. Reading it queues the mirror job;
 * `queued` is false when a job was already in flight. Either way the client
 * shows "being fetched" and polls.
 */
export const projectPendingSchema = z.object({
  state: z.literal('pending'),
  projectId: projectIdSchema,
  queued: z.boolean(),
});
export type ProjectPending = z.infer<typeof projectPendingSchema>;

/** `GET /v1/projects/:id` */
export const projectDetailSchema = projectSummarySchema.extend({
  documents: z.array(projectDocumentSchema),
  documentsFetchedAt: isoDateTimeSchema.nullable(),
  /** The project's notices, newest first (capped; the tender list filters by `projectId` for more). */
  notices: z.array(tenderListItemSchema),
  noticesTotal: z.number().int().nonnegative(),
});
export type ProjectDetail = z.infer<typeof projectDetailSchema>;

export const projectResponseSchema = z.discriminatedUnion('state', [
  z.object({ state: z.literal('ready'), project: projectDetailSchema }),
  projectPendingSchema,
]);
export type ProjectResponse = z.infer<typeof projectResponseSchema>;
