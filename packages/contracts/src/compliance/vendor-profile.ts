import { z } from 'zod';

import { moneySchema } from '../primitives/money.js';
import {
  ASSIGNMENT_STATUSES,
  CERTIFICATION_CODES,
  CLIENT_TYPES,
  CONFLICT_RELATIONSHIPS,
  CONTRACT_FORMS,
  CORE_BUSINESS_TYPES,
  EVIDENCE_TYPES,
  FIRM_ROLES,
  FUNDER_TYPES,
  FUNDERS,
  OWNERSHIP_TYPES,
  REGISTRATION_STATUSES,
  REGISTRATION_SYSTEMS,
  PROFILE_SECTOR_CODES,
  SERVICES,
  STAFF_DISCIPLINES,
  PROFILE_SUBSECTOR_CODES,
  WORKING_LANGUAGES,
} from './profile-vocabularies.js';

/**
 * A vendor organization's capability: what it declares and what it can prove.
 *
 * - `scalars`: single values (`annual_turnover_avg`, `country_of_incorporation`).
 * - `collections`: records a count or an `exists` runs over (`contracts`, `turnover`).
 * - `evidence`: the evidence documents behind a scalar; a record carries its own
 *   in its `evidence_ids` field. A fact with evidence is verified, one without
 *   is only claimed — and a claimed fact never satisfies a criterion (M3 §5).
 *
 * Absent key = not declared → verdicts are `unknown`, never `failed`.
 * A collection present as `[]` = declared empty → a count can genuinely fail.
 */
export const profileValueSchema = z.union([
  z.number(),
  z.string().max(2000),
  z.boolean(),
  moneySchema,
  // Codes from a vocabulary (services, subsectors), names (aliases) or evidence ids.
  z.array(z.string().min(1).max(200)).max(50),
  z.null(),
]);
export type ProfileValue = z.infer<typeof profileValueSchema>;

export const profileRecordSchema = z.record(z.string().min(1).max(64), profileValueSchema);
export type ProfileRecord = z.infer<typeof profileRecordSchema>;

const evidenceIdsSchema = z.array(z.string().min(1).max(64)).max(20);

export const vendorCapabilitySchema = z.object({
  scalars: z.record(z.string().min(1).max(64), profileValueSchema),
  collections: z.record(z.string().min(1).max(64), z.array(profileRecordSchema).max(500)),
  evidence: z.record(z.string().min(1).max(64), evidenceIdsSchema).optional(),
});
export type VendorCapability = z.infer<typeof vendorCapabilitySchema>;

/** The record field holding a record's evidence document ids. */
export const EVIDENCE_FIELD = 'evidence_ids';

/**
 * Input kinds the profile editor renders. `code` and `codes` take values from
 * a vocabulary, `texts` a short list of free strings (aliases), `evidence` the
 * ids of the organization's evidence documents.
 */
export const PROFILE_FIELD_KINDS = [
  'money',
  'number',
  'year',
  'text',
  'boolean',
  'date',
  'code',
  'codes',
  'texts',
  'evidence',
] as const;
export type ProfileFieldKind = (typeof PROFILE_FIELD_KINDS)[number];

/**
 * Whose editor offers a field or a collection: a company's (an organization),
 * an expert's (one person), or both. The capability itself is one shape for
 * both accounts; this only decides what each editor asks for.
 */
export const PROFILE_AUDIENCES = ['company', 'expert', 'both'] as const;
export type ProfileAudience = (typeof PROFILE_AUDIENCES)[number];

/** M3 onboarding priority: P1 needed at onboarding, P2 strongly recommended, P3 later. */
export const PROFILE_PRIORITIES = ['P1', 'P2', 'P3'] as const;
export type ProfilePriority = (typeof PROFILE_PRIORITIES)[number];

/** The closed lists a `code`/`codes` field takes its values from. */
export const PROFILE_VOCABULARIES = {
  sectors: PROFILE_SECTOR_CODES,
  subsectors: PROFILE_SUBSECTOR_CODES,
  services: SERVICES,
  firm_roles: FIRM_ROLES,
  assignment_statuses: ASSIGNMENT_STATUSES,
  client_types: CLIENT_TYPES,
  funder_types: FUNDER_TYPES,
  funders: FUNDERS,
  contract_forms: CONTRACT_FORMS,
  ownership_types: OWNERSHIP_TYPES,
  core_business_types: CORE_BUSINESS_TYPES,
  staff_disciplines: STAFF_DISCIPLINES,
  certifications: CERTIFICATION_CODES,
  registration_systems: REGISTRATION_SYSTEMS,
  registration_statuses: REGISTRATION_STATUSES,
  languages: WORKING_LANGUAGES,
  conflict_relationships: CONFLICT_RELATIONSHIPS,
  evidence_types: EVIDENCE_TYPES,
} as const satisfies Record<string, readonly string[]>;
export type ProfileVocabularyName = keyof typeof PROFILE_VOCABULARIES;

/** Whether `code` belongs to the vocabulary. */
export function isVocabularyCode(vocabulary: ProfileVocabularyName, code: string): boolean {
  return (PROFILE_VOCABULARIES[vocabulary] as readonly string[]).includes(code);
}

/** M3 profile sections: legal, registrations, financials, projects, staff, certificates, integrity. */
export const PROFILE_SECTIONS = [
  'legal',
  'registrations',
  'financials',
  'projects',
  'staff',
  'certificates',
  'integrity',
  'languages',
  'other',
] as const;
export type ProfileSection = (typeof PROFILE_SECTIONS)[number];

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
  /** The vocabulary of a `code`/`codes` field. */
  vocabulary?: ProfileVocabularyName;
  priority?: ProfilePriority;
  /**
   * Read by the engine, no longer offered by the editor: an older field a newer
   * one replaced (`value` before the two value bases), kept so stored profiles
   * keep their meaning.
   */
  legacy?: boolean;
}

/** A single declared value and the accounts whose editor asks for it. */
export interface ProfileScalarSpec extends ProfileFieldSpec {
  appliesTo: ProfileAudience;
  /** The profile section (M3 A–J) the editor files it under. */
  section?: ProfileSection;
}

export interface ProfileCollectionSpec {
  entity: string;
  fields: readonly ProfileFieldSpec[];
  appliesTo: ProfileAudience;
  section?: ProfileSection;
  priority?: ProfilePriority;
  legacy?: boolean;
}

export * from './profile-collections.js';
export * from './profile-fields.js';
export * from './profile-scales.js';
export * from './profile-specs.js';
