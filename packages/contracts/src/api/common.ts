import { z } from 'zod';

import { errorCodeSchema } from '../primitives/errors.js';

/**
 * Building blocks shared by every endpoint schema.
 *
 * Wire rules: JSON is camelCase; instants are ISO-8601 with an offset (the API
 * emits UTC `Z`); calendar dates are `YYYY-MM-DD`; a value that is known to be
 * absent is `null`, never a missing key or an empty string.
 */

/** An instant. */
export const isoDateTimeSchema = z.iso.datetime({ offset: true });
/** A calendar date with no time or zone. */
export const isoDateSchema = z.iso.date();
/** A billing or usage period, `YYYY-MM`. */
export const periodSchema = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Expected YYYY-MM');

/** An identifier minted by Pintell or Clerk (UUID, `org_…`, `user_…`). Opaque to clients. */
export const idSchema = z.string().regex(/^[A-Za-z0-9_-]{1,64}$/, 'Expected an identifier');

/** An upstream notice id, prefixed per source (`OP00312345`, `ADB-…`, `EBRD-…`). */
export const noticeIdSchema = z
  .string()
  .regex(/^[A-Za-z0-9][A-Za-z0-9._:-]{0,63}$/, 'Expected a notice id');

/** An upstream project id (`P123456`). */
export const projectIdSchema = noticeIdSchema;

/** A lowercase, hyphenated name key (companies, team leads, taxonomy roles). */
export const slugSchema = z
  .string()
  .max(200)
  .regex(/^[\p{Ll}\p{Lo}\p{N}]+(?:-[\p{Ll}\p{Lo}\p{N}]+)*$/u, 'Expected a slug');

/** A country as published upstream (English short name, e.g. `Uzbekistan`). */
export const countrySchema = z.string().trim().min(1).max(100);

/**
 * The `country` filter and facet value for notices the funder files under a region
 * rather than one country (`notices.region_label`), such as ADB's regional technical
 * assistance. No upstream spells a country this way.
 */
export const REGIONAL_COUNTRY = 'Regional';

/** A focus country group key (`cis_plus`); its label and members come from the domain package. */
export const countryGroupSchema = z
  .string()
  .regex(/^[a-z][a-z0-9_]{0,31}$/, 'Expected a group key');

/**
 * An absolute http(s) URL. Every link the UI renders passes through this, so a
 * `javascript:` or `data:` URL scraped from a notice can never reach an `href`.
 */
export const httpUrlSchema = z.url({ protocol: /^https?$/ }).max(2048);

/** Free text typed by a user into a search box. */
export const searchTextSchema = z.string().trim().min(1).max(200);

/** The same text in each product locale. */
export const localizedTextSchema = z.object({
  uz: z.string(),
  en: z.string(),
  ru: z.string(),
});
export type LocalizedText = z.infer<typeof localizedTextSchema>;

/** A value from a shared vocabulary (expert terms, categories). */
export const namedRefSchema = z.object({
  id: idSchema,
  name: z.string(),
});
export type NamedRef = z.infer<typeof namedRefSchema>;

/** One facet value and how many rows carry it under the current filters. */
export function facetBucketSchema<Value extends z.ZodType<string>>(value: Value) {
  return z.object({
    value,
    count: z.number().int().nonnegative(),
    /** Display text for upstream codes (procurement method names); null when the client translates the value. */
    label: z.string().nullable(),
  });
}
export const facetCountSchema = facetBucketSchema(z.string());
export type FacetCount = z.infer<typeof facetCountSchema>;

/** A queued background job. The client polls the resource it affects, not the job. */
export const jobAcceptedSchema = z.object({
  jobId: z.string().min(1),
  queue: z.string().min(1),
});
export type JobAccepted = z.infer<typeof jobAcceptedSchema>;

/**
 * The terminal `error` event of a server-sent event stream. Once the stream has
 * started the HTTP status is already 200, so failures travel in-band.
 */
export const streamErrorSchema = z.object({
  code: errorCodeSchema,
  message: z.string().nullable(),
});
export type StreamError = z.infer<typeof streamErrorSchema>;

/** Health of one dependency. */
export const serviceCheckSchema = z.object({
  ok: z.boolean(),
  latencyMs: z.number().nonnegative().nullable(),
  detail: z.string().nullable(),
});
export type ServiceCheck = z.infer<typeof serviceCheckSchema>;

/**
 * A query parameter that may repeat (`?country=A&country=B`). HTTP query
 * parsers yield a string for one occurrence and an array for several; both
 * are read as a list. Arrays are also accepted as-is, so a stored filter
 * (saved searches) re-validates with the same schema.
 */
export function queryListSchema<Item extends z.ZodType>(item: Item, maxItems = 50) {
  return z.union([z.array(item).max(maxItems), item.transform((value) => [value])]);
}

/** A boolean query parameter: exactly `true`/`false` on the wire, or a JSON boolean. */
export const queryBooleanSchema = z.union([
  z.boolean(),
  z.enum(['true', 'false']).transform((flag) => flag === 'true'),
]);

/** An integer query parameter within bounds. */
export function queryIntSchema(min: number, max: number) {
  return z.coerce.number().int().min(min).max(max);
}

export const NO_FIELDS_MESSAGE = 'At least one field is required';

/** Guard for PATCH bodies: an update that changes nothing is a client bug. */
export function hasAnyField(value: object): boolean {
  return Object.values(value).some((field) => field !== undefined);
}

/** `from <= to` for optional ISO dates (lexicographic order is chronological for `YYYY-MM-DD`). */
export function isOrderedRange(from: string | undefined, to: string | undefined): boolean {
  return from === undefined || to === undefined || from <= to;
}

/** `from <= to` for optional ISO instants, which may carry different offsets. */
export function isOrderedInstantRange(from: string | undefined, to: string | undefined): boolean {
  return from === undefined || to === undefined || Date.parse(from) <= Date.parse(to);
}

/** Route params for resources addressed by a Pintell id. */
export const idParamsSchema = z.object({ id: idSchema });
export type IdParams = z.infer<typeof idParamsSchema>;

/** Route params for resources addressed by a slug. */
export const slugParamsSchema = z.object({ slug: slugSchema });
export type SlugParams = z.infer<typeof slugParamsSchema>;

/** Route params for a tender (`/tenders/:id/...`). */
export const tenderParamsSchema = z.object({ id: noticeIdSchema });
export type TenderParams = z.infer<typeof tenderParamsSchema>;

/** Route params for an upstream project. */
export const projectParamsSchema = z.object({ id: projectIdSchema });
export type ProjectParams = z.infer<typeof projectParamsSchema>;
