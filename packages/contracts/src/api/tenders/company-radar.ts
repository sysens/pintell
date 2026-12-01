import { z } from 'zod';

import { radarCodeSchema, radarSeveritySchema } from '../../enums/radar.js';
import { bidderRoleSchema } from '../../enums/tenders.js';
import { isoDateSchema, isoDateTimeSchema, noticeIdSchema } from '../common.js';

/**
 * A debarment listing whose name matches the company's (docs/RADAR.md).
 * `exact`: the same name once legal forms and transliteration are set aside;
 * `similar`: close enough for a person to check, never a match by itself.
 */
export const companySanctionSchema = z.object({
  listed: z.string().max(500),
  sanctionedBy: z.string().max(200).nullable(),
  country: z.string().max(120).nullable(),
  practice: z.string().max(500).nullable(),
  from: isoDateSchema.nullable(),
  until: isoDateSchema.nullable(),
  activeToday: z.boolean(),
  /** True for the Bank's own and cross-debarments; null where the list does not establish it. */
  barsBankTenders: z.boolean().nullable(),
  match: z.enum(['exact', 'similar']),
  /** Whether the list and the company name the same country; null when either is silent. */
  sameCountry: z.boolean().nullable(),
});
export type CompanySanction = z.infer<typeof companySanctionSchema>;

/** An award the company took part in where the radar's award checks raised something. */
export const companyRadarAwardSchema = z.object({
  noticeId: noticeIdSchema,
  title: z.string(),
  role: bidderRoleSchema,
  awardDate: isoDateSchema.nullable(),
  severity: radarSeveritySchema,
  /** The award checks that raised it, most serious first. */
  codes: z.array(radarCodeSchema).max(10),
});
export type CompanyRadarAward = z.infer<typeof companyRadarAwardSchema>;

/**
 * `GET /v1/companies/:slug/radar` — the company against the debarment list,
 * and the awards it took part in that the radar flagged. Members only.
 */
export const companyRadarSchema = z.object({
  sanctions: z.array(companySanctionSchema).max(20),
  /** When the list was last confirmed current; null while none is held. */
  sanctionsCheckedAt: isoDateTimeSchema.nullable(),
  awards: z.array(companyRadarAwardSchema).max(50),
  /** The company's World Bank awards the radar has read under the current rules. */
  awardsChecked: z.number().int().nonnegative(),
});
export type CompanyRadar = z.infer<typeof companyRadarSchema>;
