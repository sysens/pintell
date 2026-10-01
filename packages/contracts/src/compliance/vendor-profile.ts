import { z } from 'zod';

import type { AccountType } from '../enums/account.js';
import { moneySchema } from '../primitives/money.js';

/**
 * A vendor organization's self-declared capability.
 *
 * - `scalars`: single values (`annual_turnover_avg`, `iso_9001`).
 * - `collections`: records a count or an `exists` runs over (`contracts`, `experts`).
 *
 * Absent key = not declared → verdicts are `unknown`, never `failed`.
 * A collection present as `[]` = declared empty → a count can genuinely fail.
 */
export const profileValueSchema = z.union([
  z.number(),
  z.string().max(2000),
  z.boolean(),
  moneySchema,
  z.null(),
]);
export type ProfileValue = z.infer<typeof profileValueSchema>;

export const profileRecordSchema = z.record(z.string().min(1).max(64), profileValueSchema);
export type ProfileRecord = z.infer<typeof profileRecordSchema>;

export const vendorCapabilitySchema = z.object({
  scalars: z.record(z.string().min(1).max(64), profileValueSchema),
  collections: z.record(z.string().min(1).max(64), z.array(profileRecordSchema).max(500)),
});
export type VendorCapability = z.infer<typeof vendorCapabilitySchema>;

/** Input kinds the profile editor renders. */
export const PROFILE_FIELD_KINDS = ['money', 'number', 'year', 'text', 'boolean'] as const;
export type ProfileFieldKind = (typeof PROFILE_FIELD_KINDS)[number];

/**
 * Whose editor offers a field or a collection: a company's (an organization),
 * an expert's (one person), or both. The capability itself is one shape for
 * both accounts; this only decides what each editor asks for.
 */
export const PROFILE_AUDIENCES = ['company', 'expert', 'both'] as const;
export type ProfileAudience = (typeof PROFILE_AUDIENCES)[number];

export interface ProfileFieldSpec {
  /** Key written into `scalars` or into a record; UI label key is `profile.field.<key>`. */
  key: string;
  kind: ProfileFieldKind;
  /**
   * The only values the field takes, when they form a closed list (a level or
   * a scale): numbers for a `number` field, strings for a `text` field. The
   * editor offers them as a choice.
   */
  options?: readonly number[] | readonly string[];
}

/** A single declared value and the accounts whose editor asks for it. */
export interface ProfileScalarSpec extends ProfileFieldSpec {
  appliesTo: ProfileAudience;
}

export interface ProfileCollectionSpec {
  entity: string;
  fields: readonly ProfileFieldSpec[];
  appliesTo: ProfileAudience;
}

/**
 * `academic_degree_level`: an expert's highest completed degree as a number,
 * so a requirement can compare it (`>= 2` reads "at least a master's"):
 * 0 no degree, 1 bachelor's, 2 master's, 3 doctorate.
 */
export const ACADEMIC_DEGREE_LEVELS = { none: 0, bachelor: 1, master: 2, doctorate: 3 } as const;
export type AcademicDegreeLevel = keyof typeof ACADEMIC_DEGREE_LEVELS;

/** `languages[].proficiency`, lowest first. */
export const PROFILE_LANGUAGE_PROFICIENCIES = ['basic', 'working', 'fluent', 'native'] as const;
export type ProfileLanguageProficiency = (typeof PROFILE_LANGUAGE_PROFICIENCIES)[number];

/** Single declared values the editor offers. Keys match canonical requirement keys. */
export const PROFILE_SCALAR_FIELDS: readonly ProfileScalarSpec[] = [
  { key: 'annual_turnover_avg', kind: 'money', appliesTo: 'company' },
  { key: 'liquid_assets', kind: 'money', appliesTo: 'company' },
  /** The largest bid security the vendor can post; the L1 `bid_security` rule compares it. */
  { key: 'bid_security', kind: 'money', appliesTo: 'company' },
  /** A company's years in business; an expert's years of professional experience. */
  { key: 'general_experience_years', kind: 'number', appliesTo: 'both' },
  { key: 'audited_financial_statements_years', kind: 'number', appliesTo: 'company' },
  { key: 'legal_registration', kind: 'boolean', appliesTo: 'company' },
  /** Not debarred or sanctioned by a development bank: firms and individuals alike. */
  { key: 'not_debarred', kind: 'boolean', appliesTo: 'both' },
  { key: 'pending_litigation', kind: 'boolean', appliesTo: 'company' },
  { key: 'local_presence', kind: 'boolean', appliesTo: 'company' },
  /** Highest completed degree on the `ACADEMIC_DEGREE_LEVELS` scale (0–3). */
  {
    key: 'academic_degree_level',
    kind: 'number',
    appliesTo: 'expert',
    options: Object.values(ACADEMIC_DEGREE_LEVELS),
  },
  /** Holds a professional certification (PMP, chartered engineer, CPA…). */
  { key: 'professional_certification', kind: 'boolean', appliesTo: 'expert' },
  /** Holds a licence the profession requires to practise. */
  { key: 'professional_license', kind: 'boolean', appliesTo: 'expert' },
  /** Declares no conflict of interest with the client or other bidders. */
  { key: 'no_conflict_of_interest', kind: 'boolean', appliesTo: 'expert' },
];

/** Record collections the editor offers. Entity names are what `count`/`exists` nodes use. */
export const PROFILE_COLLECTIONS: readonly ProfileCollectionSpec[] = [
  {
    entity: 'contracts',
    appliesTo: 'company',
    fields: [
      { key: 'description', kind: 'text' },
      { key: 'client', kind: 'text' },
      { key: 'country', kind: 'text' },
      { key: 'sector', kind: 'text' },
      { key: 'value', kind: 'money' },
      { key: 'completed_year', kind: 'year' },
      { key: 'successfully_completed', kind: 'boolean' },
      { key: 'funded_by_ifi', kind: 'boolean' },
    ],
  },
  {
    entity: 'experts',
    appliesTo: 'company',
    fields: [
      { key: 'name', kind: 'text' },
      { key: 'role', kind: 'text' },
      { key: 'years_experience', kind: 'number' },
      { key: 'degree', kind: 'text' },
    ],
  },
  {
    entity: 'certificates',
    appliesTo: 'both',
    fields: [
      { key: 'name', kind: 'text' },
      { key: 'issuer', kind: 'text' },
      { key: 'issued_year', kind: 'year' },
      { key: 'valid_until_year', kind: 'year' },
    ],
  },
  {
    entity: 'equipment',
    appliesTo: 'company',
    fields: [
      { key: 'name', kind: 'text' },
      { key: 'quantity', kind: 'number' },
      { key: 'owned', kind: 'boolean' },
    ],
  },
  /** An expert's working languages. */
  {
    entity: 'languages',
    appliesTo: 'expert',
    fields: [
      { key: 'language', kind: 'text' },
      { key: 'proficiency', kind: 'text', options: PROFILE_LANGUAGE_PROFICIENCIES },
    ],
  },
  /** An expert's own past assignments: the individual's counterpart of `contracts`. */
  {
    entity: 'assignments',
    appliesTo: 'expert',
    fields: [
      { key: 'title', kind: 'text' },
      { key: 'client', kind: 'text' },
      { key: 'country', kind: 'text' },
      { key: 'sector', kind: 'text' },
      { key: 'role', kind: 'text' },
      { key: 'start_year', kind: 'year' },
      { key: 'end_year', kind: 'year' },
      { key: 'funded_by_ifi', kind: 'boolean' },
    ],
  },
  /** An expert's degrees. */
  {
    entity: 'education',
    appliesTo: 'expert',
    fields: [
      { key: 'degree', kind: 'text' },
      { key: 'field', kind: 'text' },
      { key: 'institution', kind: 'text' },
      { key: 'year', kind: 'year' },
    ],
  },
];

/** Whether an editor for `type` offers something meant for `audience`. */
export function appliesToAccount(audience: ProfileAudience, type: AccountType): boolean {
  return audience === 'both' || audience === type;
}

const SCALARS_BY_TYPE: Readonly<Record<AccountType, readonly ProfileScalarSpec[]>> = {
  company: PROFILE_SCALAR_FIELDS.filter((spec) => appliesToAccount(spec.appliesTo, 'company')),
  expert: PROFILE_SCALAR_FIELDS.filter((spec) => appliesToAccount(spec.appliesTo, 'expert')),
};

const COLLECTIONS_BY_TYPE: Readonly<Record<AccountType, readonly ProfileCollectionSpec[]>> = {
  company: PROFILE_COLLECTIONS.filter((spec) => appliesToAccount(spec.appliesTo, 'company')),
  expert: PROFILE_COLLECTIONS.filter((spec) => appliesToAccount(spec.appliesTo, 'expert')),
};

/** The single values an account of `type` declares, in editor order (a stable array). */
export function profileScalarFieldsFor(type: AccountType): readonly ProfileScalarSpec[] {
  return SCALARS_BY_TYPE[type];
}

/** The record collections an account of `type` declares, in editor order (a stable array). */
export function profileCollectionsFor(type: AccountType): readonly ProfileCollectionSpec[] {
  return COLLECTIONS_BY_TYPE[type];
}
