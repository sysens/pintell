/**
 * Record collections the profile messages name (`webProfile.collections.<entity>`
 * and `webProfile.recordField.<entity>`): a company's and an expert's. An
 * entity outside this list is shown under its own key.
 */
export const PROFILE_ENTITIES = [
  'contracts',
  'turnover',
  'registrations',
  'staff',
  'experts',
  'certificates',
  'equipment',
  'conflict_sources',
  'languages',
  'assignments',
  'education',
] as const;
export type ProfileEntity = (typeof PROFILE_ENTITIES)[number];

export function isProfileEntity(entity: string): entity is ProfileEntity {
  return PROFILE_ENTITIES.some((known) => known === entity);
}
