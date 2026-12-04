import { z } from 'zod';

import { radarReasonSchema } from '../../enums/radar.js';
import { httpUrlSchema, isoDateTimeSchema } from '../common.js';
import { companySanctionSchema } from '../tenders/company-radar.js';

/** Names screened in one request: a joint venture, its subcontractors and the rivals (TenderRadar's `--partners`). */
export const MAX_SCREENED_NAMES = 20;

/**
 * A typed firm name: letters of any script, digits, spaces and the
 * punctuation firm names print. Markup and control characters are refused.
 */
export const screenedNameInputSchema = z
  .string()
  .trim()
  .min(2)
  .max(200)
  .regex(/^[\p{L}\p{M}\p{N} .,&'’ʻʼ"«»()/+№-]+$/u);

/** `POST /v1/organization/partners/screening` — names typed by the member, one per entry. */
export const nameScreeningInputSchema = z.object({
  names: z.array(screenedNameInputSchema).min(1).max(MAX_SCREENED_NAMES),
});
export type NameScreeningInput = z.infer<typeof nameScreeningInputSchema>;

/** A listing a name matched: the company radar's fields, the list it is on and where to confirm it. */
export const nameSanctionSchema = companySanctionSchema.extend({
  /** `worldbank` (the Bank's own list) or `idb` (the IDB's, with the banks' cross-debarments). */
  source: z.string().max(40),
  url: httpUrlSchema,
});
export type NameSanction = z.infer<typeof nameSanctionSchema>;

export const screenedNameSchema = z.object({
  name: z.string().max(200),
  /** False for a name too short to compare once legal forms are set aside: not screened, never clear. */
  screened: z.boolean(),
  /** Exact names first; a `similar` one is for a person to check, never a debarment by itself. */
  matches: z.array(nameSanctionSchema).max(10),
});
export type ScreenedName = z.infer<typeof screenedNameSchema>;

/**
 * `GET` (the organization's saved partners) and `POST` (typed names)
 * `/v1/organization/partners/screening`: each name against both debarment
 * lists, as the radar screens bidders (docs/RADAR.md). `not_checked` when the
 * lists are missing or older than the radar allows: never read as clean.
 */
export const nameScreeningSchema = z.discriminatedUnion('state', [
  z.object({
    state: z.literal('ready'),
    /** When the lists were last confirmed current (the older list's date). */
    checkedAt: isoDateTimeSchema,
    names: z.array(screenedNameSchema).max(MAX_SCREENED_NAMES),
  }),
  z.object({
    state: z.literal('not_checked'),
    reason: radarReasonSchema.extract(['no_sanctions_list', 'stale_sanctions_list']),
    checkedAt: isoDateTimeSchema.nullable(),
  }),
]);
export type NameScreening = z.infer<typeof nameScreeningSchema>;
