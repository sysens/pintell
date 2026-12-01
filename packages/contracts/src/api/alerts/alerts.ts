import { z } from 'zod';

import { staleFactKindSchema } from '../../enums/compliance.js';
import { alertFrequencySchema } from '../../enums/platform.js';
import { radarCodeSchema } from '../../enums/radar.js';
import { errorCodeSchema } from '../../primitives/errors.js';
import { cursorPageSchema, cursorQuerySchema } from '../../primitives/pagination.js';
import {
  hasAnyField,
  idSchema,
  isoDateTimeSchema,
  NO_FIELDS_MESSAGE,
  noticeIdSchema,
  periodSchema,
  queryBooleanSchema,
} from '../common.js';
import { tenderFiltersSchema } from '../tenders/filters.js';

const countSchema = z.number().int().nonnegative();

/** Saved searches per user; the list endpoint returns them all. */
export const MAX_SAVED_SEARCHES = 50;

const savedSearchNameSchema = z.string().trim().min(1).max(120);

/** A stored tender filter set and how often its new matches are announced. */
export const savedSearchSchema = z.object({
  id: idSchema,
  name: savedSearchNameSchema,
  filters: tenderFiltersSchema,
  frequency: alertFrequencySchema,
  /** Tenders matching since the last alert. */
  newMatches: countSchema,
  lastNotifiedAt: isoDateTimeSchema.nullable(),
  createdAt: isoDateTimeSchema,
  updatedAt: isoDateTimeSchema,
});
export type SavedSearch = z.infer<typeof savedSearchSchema>;

/** `GET /v1/saved-searches` — newest first. */
export const savedSearchListResponseSchema = z.object({
  items: z.array(savedSearchSchema).max(MAX_SAVED_SEARCHES),
});
export type SavedSearchListResponse = z.infer<typeof savedSearchListResponseSchema>;

/** `POST /v1/saved-searches` */
export const createSavedSearchBodySchema = z.object({
  name: savedSearchNameSchema,
  filters: tenderFiltersSchema,
  frequency: alertFrequencySchema.default('daily'),
});
export type CreateSavedSearchBody = z.infer<typeof createSavedSearchBodySchema>;

/** `PATCH /v1/saved-searches/:id` */
export const updateSavedSearchBodySchema = z
  .object({
    name: savedSearchNameSchema.optional(),
    filters: tenderFiltersSchema.optional(),
    frequency: alertFrequencySchema.optional(),
  })
  .refine(hasAnyField, NO_FIELDS_MESSAGE);
export type UpdateSavedSearchBody = z.infer<typeof updateSavedSearchBodySchema>;

const notificationBase = {
  id: idSchema,
  readAt: isoDateTimeSchema.nullable(),
  createdAt: isoDateTimeSchema,
};

/** An in-app notification. Text is rendered client-side from `kind` and `data`. */
export const notificationSchema = z.discriminatedUnion('kind', [
  z.object({
    ...notificationBase,
    kind: z.literal('saved_search_match'),
    data: z.object({
      savedSearchId: idSchema,
      savedSearchName: z.string(),
      matches: z.number().int().min(1),
      /** The first few matching tenders, newest first. */
      noticeIds: z.array(noticeIdSchema).max(10),
    }),
  }),
  z.object({
    ...notificationBase,
    kind: z.literal('deadline_reminder'),
    data: z.object({ noticeId: noticeIdSchema, title: z.string(), deadlineAt: isoDateTimeSchema }),
  }),
  z.object({
    ...notificationBase,
    kind: z.literal('document_ready'),
    data: z.object({
      documentId: idSchema,
      noticeId: noticeIdSchema,
      filename: z.string().nullable(),
      requirementsFound: countSchema.nullable(),
    }),
  }),
  z.object({
    ...notificationBase,
    kind: z.literal('document_failed'),
    data: z.object({
      documentId: idSchema,
      noticeId: noticeIdSchema,
      filename: z.string().nullable(),
      code: errorCodeSchema,
    }),
  }),
  z.object({
    ...notificationBase,
    kind: z.literal('organization_confirmed'),
    data: z.object({}),
  }),
  z.object({
    ...notificationBase,
    kind: z.literal('organization_rejected'),
    data: z.object({ note: z.string().nullable() }),
  }),
  z.object({
    ...notificationBase,
    kind: z.literal('quota_warning'),
    data: z.object({ period: periodSchema, usedPercent: z.number().int().min(0).max(100) }),
  }),
  z.object({
    ...notificationBase,
    kind: z.literal('radar_signal'),
    /** A tender the organization checked got a high risk signal (docs/RADAR.md). */
    data: z.object({
      noticeId: noticeIdSchema,
      title: z.string(),
      /** The checks that raised it, as the radar names them. */
      codes: z.array(radarCodeSchema).min(1).max(5),
    }),
  }),
  z.object({
    ...notificationBase,
    kind: z.literal('profile_freshness'),
    /** What time has overtaken in the profile (M3 §2), for the firm to update. */
    data: z.object({
      items: z
        .array(z.object({ kind: staleFactKindSchema, subject: z.string().max(200) }))
        .min(1)
        .max(20),
    }),
  }),
]);
export type Notification = z.infer<typeof notificationSchema>;

/** `GET /v1/notifications` — newest first. */
export const notificationListQuerySchema = cursorQuerySchema.extend({
  unreadOnly: queryBooleanSchema.optional(),
});
export type NotificationListQuery = z.infer<typeof notificationListQuerySchema>;

export const notificationListResponseSchema = cursorPageSchema(notificationSchema).extend({
  unreadCount: countSchema,
});
export type NotificationListResponse = z.infer<typeof notificationListResponseSchema>;

/** `POST /v1/notifications/read` — some ids, or everything. */
export const markNotificationsReadBodySchema = z.union([
  z.object({ ids: z.array(idSchema).min(1).max(100) }),
  z.object({ all: z.literal(true) }),
]);
export type MarkNotificationsReadBody = z.infer<typeof markNotificationsReadBodySchema>;

export const markNotificationsReadResponseSchema = z.object({
  updated: countSchema,
  unreadCount: countSchema,
});
export type MarkNotificationsReadResponse = z.infer<typeof markNotificationsReadResponseSchema>;
