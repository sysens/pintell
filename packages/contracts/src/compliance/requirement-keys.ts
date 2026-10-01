import { z } from 'zod';

/**
 * Canonical requirement keys (rewrite decision R9). The model is offered this
 * list as an enum so one criterion cannot fork into several spellings. Keys the
 * list does not cover are namespaced `other:<snake_case>` and grouped for review;
 * operators promote recurring ones into the vocabulary (seeded into the database).
 */
export const CANONICAL_REQUIREMENT_KEYS = [
  // financial capacity
  'annual_turnover_avg',
  'liquid_assets',
  'financial_resources_access',
  'audited_financial_statements_years',
  'bid_security',
  // experience
  'general_experience_years',
  'similar_contracts_count',
  'specific_experience',
  'key_experts',
  'equipment',
  // eligibility & legal
  'legal_registration',
  'nationality_eligibility',
  'not_debarred',
  'no_conflict_of_interest',
  'pending_litigation',
  'historical_non_performance',
  'manufacturer_authorization',
  'local_presence',
  // quality & credentials
  'quality_certification',
  'environmental_certification',
  'professional_license',
  'academic_degree',
  'language_proficiency',
] as const;
export const canonicalRequirementKeySchema = z.enum(CANONICAL_REQUIREMENT_KEYS);
export type CanonicalRequirementKey = z.infer<typeof canonicalRequirementKeySchema>;

export const OTHER_KEY_PREFIX = 'other:';

/**
 * A key a draft may carry: canonical, a key operators added to the vocabulary
 * at runtime (plain snake_case; extraction only offers active ones), or
 * `other:` followed by a snake_case slug. The database's foreign key decides
 * whether a non-`other:` key actually exists.
 */
export const requirementKeySchema = z.union([
  canonicalRequirementKeySchema,
  z.string().regex(/^[a-z][a-z0-9_]{1,56}$/, 'Expected a vocabulary key'),
  z.string().regex(/^other:[a-z][a-z0-9_]{1,56}$/, 'Expected other:<snake_case>'),
]);
export type RequirementKey = z.infer<typeof requirementKeySchema>;

export function isCanonicalKey(key: string): key is CanonicalRequirementKey {
  return canonicalRequirementKeySchema.safeParse(key).success;
}
