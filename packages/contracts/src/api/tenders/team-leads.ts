import { z } from 'zod';

import { emailSourceSchema } from '../../enums/tenders.js';
import { pageQuerySchema, pageSchema } from '../../primitives/pagination.js';
import { isoDateTimeSchema, searchTextSchema, slugSchema } from '../common.js';

const countSchema = z.number().int().nonnegative();

/** `GET /v1/team-leads` — the World Bank staff behind the mirrored projects. */
export const teamLeadListQuerySchema = pageQuerySchema.extend({
  /** Part of the name, case-insensitive. */
  q: searchTextSchema.optional(),
});
export type TeamLeadListQuery = z.infer<typeof teamLeadListQuerySchema>;

/**
 * One team lead in the roster. Looked-up leads come first: `checkedAt` tells
 * "nothing was found" (set) apart from "nothing was looked for yet" (null).
 */
export const teamLeadRowSchema = z.object({
  slug: slugSchema,
  name: z.string(),
  title: z.string().nullable(),
  unit: z.string().nullable(),
  countryOffice: z.string().nullable(),
  workEmail: z.string().max(320).nullable(),
  emailSource: emailSourceSchema.nullable(),
  checkedAt: isoDateTimeSchema.nullable(),
  /** Mirrored projects naming this lead. */
  projects: countSchema,
  /** Open opportunities across those projects. */
  openNotices: countSchema,
});
export type TeamLeadRow = z.infer<typeof teamLeadRowSchema>;

export const teamLeadListResponseSchema = pageSchema(teamLeadRowSchema);
export type TeamLeadListResponse = z.infer<typeof teamLeadListResponseSchema>;
