import { z } from 'zod';

import { errorCodeSchema } from '../../primitives/errors.js';
import { httpUrlSchema, isoDateTimeSchema } from '../common.js';
import { parseEvidenceRun } from './evidence.js';

/*
 * The lookup of a directory expert's present work and contacts. A member asks
 * for it on the expert's page; the worker asks a people-data gateway (treg),
 * which tries its providers one after another until one answers:
 * - the person's public profile, for the position held now;
 * - a work email and a personal email, each checked for deliverability;
 * and, where the profile names the project of that position, a web search and
 * a model reading of its results for when the project ends.
 *
 * The answers are a provider's best match, not a confirmed fact: an address
 * says how it was checked, and an end date quotes the page it was read on.
 * One lookup is kept per expert and shown to every member, so a second
 * organization does not pay for what the first already found.
 */

/** `verified`: a deliverability check passed; `invalid`: it failed; `unverified`: none could be made. */
export const LOOKUP_EMAIL_STATUSES = ['verified', 'unverified', 'invalid'] as const;
export const lookupEmailStatusSchema = z.enum(LOOKUP_EMAIL_STATUSES);
export type LookupEmailStatus = z.infer<typeof lookupEmailStatusSchema>;

export const expertLookupEmailSchema = z.object({
  address: z.string().min(3).max(320),
  status: lookupEmailStatusSchema,
  /** The data provider that returned it, as the gateway names it. */
  provider: z.string().nullable(),
  /**
   * A second provider that returned the same address on its own; null when
   * none did or none was asked. Two sources agreeing is not proof, but an
   * address only one of them holds is the likelier to be stale or another's.
   */
  confirmedBy: z.string().nullable().default(null),
  /**
   * Whether the address is on the present employer's own domain: false is
   * usually a former employer's mailbox. Null where the employer's domain is
   * not known, and always for a personal address.
   */
  atEmployer: z.boolean().nullable().default(null),
});
export type ExpertLookupEmail = z.infer<typeof expertLookupEmailSchema>;

/** A position the person holds now, as their public profile states it. */
export const expertLookupPositionSchema = z.object({
  title: z.string().nullable(),
  employer: z.string().nullable(),
  location: z.string().nullable(),
  /** `YYYY-MM` or `YYYY`, as far as the profile dates it. */
  startDate: z
    .string()
    .regex(/^\d{4}(-\d{2})?$/u)
    .nullable(),
  description: z.string().nullable(),
});
export type ExpertLookupPosition = z.infer<typeof expertLookupPositionSchema>;

/** `YYYY`, `YYYY-MM` or `YYYY-MM-DD`: as exact as the source is. */
export const partialDateSchema = z.string().regex(/^\d{4}(-\d{2}(-\d{2})?)?$/u);

/**
 * Who publishes a page an end date was read on: the project's `funder` (a
 * bank, a donor), its `client` (the authority the works are for), the
 * `consultant` (the expert's own company), the `media`, or someone `other`.
 * The first three speak for the project; a news report repeats them, often late.
 */
export const LOOKUP_SOURCE_KINDS = ['funder', 'client', 'consultant', 'media', 'other'] as const;
export const lookupSourceKindSchema = z.enum(LOOKUP_SOURCE_KINDS);
export type LookupSourceKind = z.infer<typeof lookupSourceKindSchema>;

/** A page a web search found that states an end date, quoted word for word. */
export const expertLookupDateSourceSchema = z.object({
  url: httpUrlSchema,
  title: z.string().nullable(),
  quote: z.string(),
  kind: lookupSourceKindSchema.default('other'),
  /** The day the page was published (`YYYY-MM-DD`), where the search knows it. */
  published: z.string().nullable().default(null),
});
export type ExpertLookupDateSource = z.infer<typeof expertLookupDateSourceSchema>;

/** The project of the present position, where the profile names one. */
export const expertLookupProjectSchema = z.object({
  name: z.string(),
  country: z.string().nullable(),
  funder: z.string().nullable(),
  summary: z.string().nullable(),
  /** When the project, or the assignment on it, is expected to end. */
  endDate: partialDateSchema.nullable(),
  /** Where the end date was read. */
  endDateSource: expertLookupDateSourceSchema.nullable(),
  /**
   * A different end another page states for the same project: shown beside
   * the first so a reader sees that the sources disagree. Null when they agree.
   */
  otherEndDate: z
    .object({ endDate: partialDateSchema, source: expertLookupDateSourceSchema })
    .nullable()
    .default(null),
});
export type ExpertLookupProject = z.infer<typeof expertLookupProjectSchema>;

export const expertLookupSchema = z.object({
  positions: z.array(expertLookupPositionSchema),
  project: expertLookupProjectSchema.nullable(),
  workEmail: expertLookupEmailSchema.nullable(),
  personalEmail: expertLookupEmailSchema.nullable(),
  checkedAt: isoDateTimeSchema,
});
export type ExpertLookup = z.infer<typeof expertLookupSchema>;

/** Where a lookup stands: nothing asked, one under way, or the last one failed. */
export const EXPERT_LOOKUP_STATES = ['idle', 'running', 'failed'] as const;
export const expertLookupStateSchema = z.enum(EXPERT_LOOKUP_STATES);
export type ExpertLookupState = z.infer<typeof expertLookupStateSchema>;

/** `GET /v1/experts/:id/lookup`: what is known, and whether more may be asked. */
export const expertLookupResponseSchema = z.object({
  /** False on a deployment without a people-data provider: the page offers nothing. */
  available: z.boolean(),
  lookup: expertLookupSchema.nullable(),
  state: expertLookupStateSchema,
  /** Why the last lookup failed (`service_unavailable`, `feature_disabled`). */
  failureCode: errorCodeSchema.nullable(),
  /**
   * Whether a lookup may be asked now: the profile has a LinkedIn address to
   * look up by, and nothing was found yet or what was found is old.
   */
  canRequest: z.boolean(),
  remainingToday: z.number().int().nonnegative(),
});
export type ExpertLookupResponse = z.infer<typeof expertLookupResponseSchema>;

/**
 * Lookups an organization may ask for per UTC day. Each is paid by the
 * deployment at the providers' rates (a few cents to tens of cents), so the
 * allowance keeps a curious hour from becoming a bill.
 */
export const EXPERT_LOOKUP_DAILY_LIMIT = 20;
/** A lookup younger than this is shown as it is; an older one may be asked again. */
export const EXPERT_LOOKUP_FRESH_DAYS = 30;

export const EXPERT_LOOKUP_REQUEST_STATUSES = [
  'queued',
  'up_to_date',
  'limit_reached',
  'no_profile',
] as const;
export const expertLookupRequestStatusSchema = z.enum(EXPERT_LOOKUP_REQUEST_STATUSES);
export type ExpertLookupRequestStatus = z.infer<typeof expertLookupRequestStatusSchema>;

/** `POST /v1/experts/:id/lookup`: asks the worker to look the expert up. */
export const expertLookupRequestResponseSchema = z.object({
  status: expertLookupRequestStatusSchema,
  remainingToday: z.number().int().nonnegative(),
});
export type ExpertLookupRequestResponse = z.infer<typeof expertLookupRequestResponseSchema>;

/**
 * Where a lookup under way is noted (Redis; the API writes `running`, the
 * worker clears it or leaves why it failed — a runtime contract between the
 * two). The lookups themselves are rows of `expert_lookups`.
 */
export const EXPERT_LOOKUP_KEYS = {
  run: (expertId: string): string => `pintell:expert-lookup:v1:run:${expertId}`,
} as const;

/** A lookup that never reported back stops showing as under way after this. */
export const EXPERT_LOOKUP_RUN_TTL_SECONDS = 10 * 60;

/** What the `run` key says, read back: the same words an evidence check leaves. */
export function parseLookupRun(value: string | null): {
  state: ExpertLookupState;
  failureCode: z.infer<typeof errorCodeSchema> | null;
} {
  return parseEvidenceRun(value);
}
