import { z } from 'zod';

import {
  cefrLevelSchema,
  degreeSchema,
  languageProficiencySchema,
  termKindSchema,
} from '../../enums/platform.js';
import { pageSchema } from '../../primitives/pagination.js';
import {
  hasAnyField,
  httpUrlSchema,
  idSchema,
  isoDateSchema,
  isoDateTimeSchema,
  isOrderedRange,
  NO_FIELDS_MESSAGE,
  queryIntSchema,
  queryListSchema,
  searchTextSchema,
  slugSchema,
} from '../common.js';
import { expertCardSchema, expertSchema } from '../experts/profile.js';
import { operatorRefSchema } from './organizations.js';

const countSchema = z.number().int().nonnegative();

function optionalText(max: number) {
  return z.string().trim().min(1).max(max).nullable().default(null);
}
const optionalId = idSchema.nullable().default(null);
const optionalDate = isoDateSchema.nullable().default(null);

interface DatedRow {
  startDate: string | null;
  endDate: string | null;
}
const datesOrdered = {
  check: (row: DatedRow) => isOrderedRange(row.startDate ?? undefined, row.endDate ?? undefined),
  params: { message: 'endDate is before startDate', path: ['endDate'] },
};

/** A storage key handed out by the photo upload endpoint. */
export const photoKeySchema = z
  .string()
  .regex(/^(?!.*\.\.)[A-Za-z0-9][A-Za-z0-9/_.-]{0,299}$/, 'Expected a storage key');

/** An expert as operators edit it: the public profile plus bookkeeping. */
export const consoleExpertSchema = expertSchema.extend({
  photoKey: photoKeySchema.nullable(),
  addedBy: operatorRefSchema.nullable(),
});
export type ConsoleExpert = z.infer<typeof consoleExpertSchema>;

/** The console list reuses the directory filters (`expertListQuerySchema`). */
export const consoleExpertListResponseSchema = pageSchema(expertCardSchema);
export type ConsoleExpertListResponse = z.infer<typeof consoleExpertListResponseSchema>;

/**
 * `POST /v1/console/experts` and `PUT /v1/console/experts/:id` (full replace).
 * Vocabulary values are term ids from `GET/POST /v1/console/terms`;
 * `informationHtml` is sanitised by the API before storage.
 */
export const expertInputSchema = z.object({
  fullName: z.string().trim().min(1).max(200),
  categoryId: idSchema,
  /** From the photo upload; null removes the photo. */
  photoKey: photoKeySchema.nullable().default(null),
  briefInfo: optionalText(500),
  about: optionalText(10_000),
  contactInfo: optionalText(1000),
  linkedinUrl: httpUrlSchema.nullable().default(null),
  roleSlugs: z.array(slugSchema).max(10).default([]),
  jobIds: z.array(idSchema).max(50).default([]),
  skillIds: z.array(idSchema).max(100).default([]),
  experiences: z
    .array(
      z
        .object({
          companyId: optionalId,
          jobTitleId: optionalId,
          regionId: optionalId,
          startDate: optionalDate,
          endDate: optionalDate,
          informationHtml: optionalText(20_000),
        })
        .refine(datesOrdered.check, datesOrdered.params),
    )
    .max(100)
    .default([]),
  educations: z
    .array(
      z
        .object({
          degree: degreeSchema.nullable().default(null),
          institutionId: optionalId,
          fieldOfStudy: optionalText(200),
          startDate: optionalDate,
          endDate: optionalDate,
          grade: optionalText(60),
          description: optionalText(2000),
        })
        .refine(datesOrdered.check, datesOrdered.params),
    )
    .max(30)
    .default([]),
  languages: z
    .array(
      z.object({
        languageId: idSchema,
        level: cefrLevelSchema.nullable().default(null),
        proficiency: languageProficiencySchema.nullable().default(null),
      }),
    )
    .max(30)
    .default([]),
  organizations: z
    .array(
      z
        .object({ organizationId: idSchema, startDate: optionalDate, endDate: optionalDate })
        .refine(datesOrdered.check, datesOrdered.params),
    )
    .max(50)
    .default([]),
  certificates: z
    .array(
      z.object({
        certificateId: idSchema,
        issuerId: optionalId,
        issuedOn: optionalDate,
        credentialId: optionalText(200),
        purpose: optionalText(300),
      }),
    )
    .max(100)
    .default([]),
});
export type ExpertInput = z.infer<typeof expertInputSchema>;
export type ExpertInputDraft = z.input<typeof expertInputSchema>;

export const EXPERT_PHOTO_CONTENT_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export const expertPhotoContentTypeSchema = z.enum(EXPERT_PHOTO_CONTENT_TYPES);
export type ExpertPhotoContentType = z.infer<typeof expertPhotoContentTypeSchema>;
export const MAX_EXPERT_PHOTO_BYTES = 5 * 1024 * 1024;

/** `POST /v1/console/experts/photo-upload` — presigned PUT; send `photoKey` in the expert input. */
export const expertPhotoUploadBodySchema = z.object({
  contentType: expertPhotoContentTypeSchema,
  sizeBytes: z.number().int().min(1).max(MAX_EXPERT_PHOTO_BYTES),
});
export type ExpertPhotoUploadBody = z.infer<typeof expertPhotoUploadBodySchema>;

export const expertPhotoUploadTicketSchema = z.object({
  photoKey: photoKeySchema,
  uploadUrl: httpUrlSchema,
  method: z.literal('PUT'),
  headers: z.record(z.string(), z.string()),
  expiresAt: isoDateTimeSchema,
});
export type ExpertPhotoUploadTicket = z.infer<typeof expertPhotoUploadTicketSchema>;

/** `GET /v1/console/experts/match` — duplicate check before saving. */
export const expertMatchQuerySchema = z
  .object({
    fullName: z.string().trim().min(1).max(200).optional(),
    linkedinUrl: httpUrlSchema.optional(),
    /** The expert being edited, so it does not match itself. */
    excludeId: idSchema.optional(),
  })
  .refine((query) => query.fullName !== undefined || query.linkedinUrl !== undefined, {
    message: 'fullName or linkedinUrl is required',
  });
export type ExpertMatchQuery = z.infer<typeof expertMatchQuerySchema>;

/** Matching is on the folded name key and the canonical LinkedIn URL. */
export const EXPERT_MATCH_FIELDS = ['name', 'linkedin'] as const;
export const expertMatchFieldSchema = z.enum(EXPERT_MATCH_FIELDS);
export type ExpertMatchField = z.infer<typeof expertMatchFieldSchema>;

export const expertMatchResponseSchema = z.object({
  matches: z.array(
    z.object({ expert: expertCardSchema, matchedOn: z.array(expertMatchFieldSchema).min(1) }),
  ),
});
export type ExpertMatchResponse = z.infer<typeof expertMatchResponseSchema>;

/** The seat an expert is filed under. Inactive categories are not offered for new experts. */
export const expertCategorySchema = z.object({
  id: idSchema,
  name: z.string(),
  isActive: z.boolean(),
  position: countSchema,
  expertCount: countSchema,
  createdAt: isoDateTimeSchema,
  updatedAt: isoDateTimeSchema,
});
export type ExpertCategory = z.infer<typeof expertCategorySchema>;

export const expertCategoryListResponseSchema = z.object({ items: z.array(expertCategorySchema) });
export type ExpertCategoryListResponse = z.infer<typeof expertCategoryListResponseSchema>;

const categoryNameSchema = z.string().trim().min(1).max(160);
const positionSchema = z.number().int().min(0).max(10_000);

/** `POST /v1/console/expert-categories` */
export const createExpertCategoryBodySchema = z.object({
  name: categoryNameSchema,
  isActive: z.boolean().default(true),
  position: positionSchema.default(0),
});
export type CreateExpertCategoryBody = z.infer<typeof createExpertCategoryBodySchema>;

/** `PATCH /v1/console/expert-categories/:id` */
export const updateExpertCategoryBodySchema = z
  .object({
    name: categoryNameSchema.optional(),
    isActive: z.boolean().optional(),
    position: positionSchema.optional(),
  })
  .refine(hasAnyField, NO_FIELDS_MESSAGE);
export type UpdateExpertCategoryBody = z.infer<typeof updateExpertCategoryBodySchema>;

/**
 * `DELETE /v1/console/expert-categories/:id` — a category still used by an
 * expert is deactivated instead of deleted, and the response says which happened.
 */
export const deleteExpertCategoryResponseSchema = z.discriminatedUnion('outcome', [
  z.object({ outcome: z.literal('deleted') }),
  z.object({ outcome: z.literal('deactivated'), category: expertCategorySchema }),
]);
export type DeleteExpertCategoryResponse = z.infer<typeof deleteExpertCategoryResponseSchema>;

/** A value of one of the six shared expert vocabularies. */
export const termSchema = z.object({
  id: idSchema,
  kind: termKindSchema,
  name: z.string(),
  /** Profiles referencing the value. */
  usage: countSchema,
});
export type Term = z.infer<typeof termSchema>;

/**
 * `GET /v1/console/terms` — type-ahead over one vocabulary. With `id`
 * (repeatable) it answers exactly those values, used or not, so a filter
 * chosen from a shared link can still name a value no expert matches now.
 */
export const termListQuerySchema = z.object({
  kind: termKindSchema,
  q: searchTextSchema.optional(),
  id: queryListSchema(idSchema, 100).optional(),
  limit: queryIntSchema(1, 100).default(30),
});
export type TermListQuery = z.infer<typeof termListQuerySchema>;

export const termListResponseSchema = z.object({ items: z.array(termSchema) });
export type TermListResponse = z.infer<typeof termListResponseSchema>;

/** `POST /v1/console/terms` — returns the existing value when the folded name matches. */
export const getOrCreateTermBodySchema = z.object({
  kind: termKindSchema,
  name: z.string().trim().min(1).max(200),
});
export type GetOrCreateTermBody = z.infer<typeof getOrCreateTermBodySchema>;

export const getOrCreateTermResponseSchema = z.object({
  term: termSchema,
  created: z.boolean(),
});
export type GetOrCreateTermResponse = z.infer<typeof getOrCreateTermResponseSchema>;
