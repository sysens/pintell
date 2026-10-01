import { z } from 'zod';

import {
  documentKindSchema,
  documentOriginSchema,
  documentStatusSchema,
} from '../../enums/documents.js';
import { documentStageSchema } from '../../enums/product.js';
import { tenderStageSchema } from '../../enums/tenders.js';
import { pageQuerySchema, pageSchema } from '../../primitives/pagination.js';
import {
  countrySchema,
  httpUrlSchema,
  idSchema,
  isoDateSchema,
  isoDateTimeSchema,
  noticeIdSchema,
  projectIdSchema,
  queryBooleanSchema,
  queryListSchema,
  searchTextSchema,
} from '../common.js';
import { extractionProgressSchema } from '../compliance/requirements.js';
import {
  consoleExpertPositionSchema,
  consoleNoticeAwardSchema,
  consoleProjectProfileSchema,
  consoleTeamLeadSchema,
} from './explorer-records.js';
import { consoleNoticeSchema } from './notices.js';
import { consoleRequirementSchema } from './review.js';

const countSchema = z.number().int().nonnegative();

/** A project, aggregated from the notices that name it. */
export const explorerProjectSchema = z.object({
  projectId: projectIdSchema,
  name: z.string().nullable(),
  country: countrySchema.nullable(),
  notices: countSchema,
  openNotices: countSchema,
  documents: countSchema,
  requirements: countSchema,
  latestPublishedOn: isoDateSchema.nullable(),
});
export type ExplorerProject = z.infer<typeof explorerProjectSchema>;

/**
 * `focus`: projects with an open opportunity in the focus country group — the
 * corpus the product serves, and the default. `all` answers "why is this
 * project missing", which is usually scope.
 */
export const EXPLORER_SCOPES = ['focus', 'all'] as const;
export const explorerScopeSchema = z.enum(EXPLORER_SCOPES);
export type ExplorerScope = z.infer<typeof explorerScopeSchema>;

/** `GET /v1/console/explorer/projects` */
export const explorerProjectListQuerySchema = pageQuerySchema.extend({
  q: searchTextSchema.optional(),
  country: countrySchema.optional(),
  scope: explorerScopeSchema.default('focus'),
});
export type ExplorerProjectListQuery = z.infer<typeof explorerProjectListQuerySchema>;

export const explorerProjectListResponseSchema = pageSchema(explorerProjectSchema);
export type ExplorerProjectListResponse = z.infer<typeof explorerProjectListResponseSchema>;

/**
 * `GET /v1/console/explorer/projects/:id`. `profile` is null until the project
 * row is mirrored (a project known only from its notices); `teamLeads` in
 * published order.
 */
export const explorerProjectDetailSchema = z.object({
  projectId: projectIdSchema,
  name: z.string().nullable(),
  country: countrySchema.nullable(),
  profile: consoleProjectProfileSchema.nullable(),
  teamLeads: z.array(consoleTeamLeadSchema),
  notices: z.array(
    z.object({
      noticeId: noticeIdSchema,
      title: z.string(),
      noticeType: z.string(),
      stage: tenderStageSchema,
      publishedOn: isoDateSchema.nullable(),
      deadlineDate: isoDateSchema.nullable(),
      requirements: countSchema,
      documents: countSchema,
    }),
  ),
});
export type ExplorerProjectDetail = z.infer<typeof explorerProjectDetailSchema>;

/**
 * A stored document with its fetch and parse bookkeeping. `noticeIds` is a
 * list because identity is the content: one TOR is routinely linked by several
 * notices of the same project.
 */
export const consoleDocumentSchema = z.object({
  id: idSchema,
  url: httpUrlSchema.nullable(),
  filename: z.string().nullable(),
  kind: documentKindSchema,
  status: documentStatusSchema,
  stage: documentStageSchema,
  origin: documentOriginSchema,
  ownerOrganizationId: idSchema.nullable(),
  linkContext: z.string().nullable(),
  contentType: z.string().nullable(),
  sizeBytes: countSchema.nullable(),
  textChars: countSchema.nullable(),
  pageCount: countSchema.nullable(),
  hasTextLayer: z.boolean().nullable(),
  parser: z.string().nullable(),
  parseError: z.string().nullable(),
  httpStatus: z.number().int().min(100).max(599).nullable(),
  lastError: z.string().nullable(),
  attempts: countSchema,
  fetchedAt: isoDateTimeSchema.nullable(),
  createdAt: isoDateTimeSchema,
  noticeIds: z.array(noticeIdSchema),
  projectIds: z.array(projectIdSchema),
  requirements: countSchema,
});
export type ConsoleDocument = z.infer<typeof consoleDocumentSchema>;

/** `GET /v1/console/documents` — newest first. */
export const consoleDocumentListQuerySchema = pageQuerySchema.extend({
  status: queryListSchema(documentStatusSchema).optional(),
  kind: queryListSchema(documentKindSchema).optional(),
  origin: documentOriginSchema.optional(),
  stage: queryListSchema(documentStageSchema).optional(),
  noticeId: noticeIdSchema.optional(),
  /** Documents linked by any notice of the project. */
  projectId: projectIdSchema.optional(),
  /** `false` finds scans (no text layer); documents never parsed match neither. */
  hasTextLayer: queryBooleanSchema.optional(),
  q: searchTextSchema.optional(),
});
export type ConsoleDocumentListQuery = z.infer<typeof consoleDocumentListQuerySchema>;

export const consoleDocumentListResponseSchema = pageSchema(consoleDocumentSchema);
export type ConsoleDocumentListResponse = z.infer<typeof consoleDocumentListResponseSchema>;

/**
 * `GET /v1/console/explorer/projects/:id/documents` — the documents any notice of the
 * project links (legacy explorer project table), newest first, under the explorer module.
 */
export const explorerProjectDocumentsQuerySchema = pageQuerySchema;
export type ExplorerProjectDocumentsQuery = z.infer<typeof explorerProjectDocumentsQuerySchema>;

/**
 * `GET /v1/console/explorer/notices/:id`. `award` is null unless the notice's
 * award body has been parsed.
 */
export const explorerNoticeDetailSchema = z.object({
  notice: consoleNoticeSchema,
  extraction: extractionProgressSchema,
  documents: z.array(consoleDocumentSchema),
  requirements: countSchema,
  expertPositions: z.array(consoleExpertPositionSchema),
  award: consoleNoticeAwardSchema.nullable(),
});
export type ExplorerNoticeDetail = z.infer<typeof explorerNoticeDetailSchema>;

/** `GET /v1/console/explorer/documents/:id` */
export const explorerDocumentDetailSchema = z.object({
  document: consoleDocumentSchema,
  requirements: z.array(consoleRequirementSchema),
});
export type ExplorerDocumentDetail = z.infer<typeof explorerDocumentDetailSchema>;
