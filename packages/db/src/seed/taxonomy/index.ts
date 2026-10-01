import type { expertTypes } from '../../schema/experts.js';
import type { ExpertFamilySeed, LocalizedName } from '../types.js';
import { ENVIRONMENTAL_AND_SOCIAL } from './environmental-social.js';
import { FINANCE_ECONOMICS_AUDIT } from './finance.js';
import { LEGAL_AND_REGULATORY } from './legal.js';
import { PROCUREMENT_AND_CONTRACT } from './procurement.js';
import { PROJECT_MANAGEMENT } from './project-management.js';

/**
 * The expertise taxonomy, converted from the legacy fixture
 * (apps/experts/fixtures/expert_types.json): five families, 36 roles, in the
 * source list's order. Project management is first because almost every
 * tender names it.
 */
export const EXPERT_TAXONOMY: readonly ExpertFamilySeed[] = [
  PROJECT_MANAGEMENT,
  PROCUREMENT_AND_CONTRACT,
  FINANCE_ECONOMICS_AUDIT,
  ENVIRONMENTAL_AND_SOCIAL,
  LEGAL_AND_REGULATORY,
];

export type ExpertTypeRow = typeof expertTypes.$inferInsert;

function toRow(
  slug: string,
  parentSlug: string | null,
  name: LocalizedName,
  signalTerms: readonly string[],
  position: number,
): ExpertTypeRow {
  return {
    slug,
    parentSlug,
    nameEn: name.en,
    nameUz: name.uz,
    nameRu: name.ru,
    signalTerms: [...signalTerms],
    position,
  };
}

/** Family rows, positions 1…n in list order. Insert these before any role. */
export function expertFamilyRows(): ExpertTypeRow[] {
  return EXPERT_TAXONOMY.map((family, index) =>
    toRow(family.slug, null, family.name, [], index + 1),
  );
}

/** Role rows, positions 1…n within their family. */
export function expertRoleRows(): ExpertTypeRow[] {
  return EXPERT_TAXONOMY.flatMap((family) =>
    family.roles.map((role, index) =>
      toRow(role.slug, family.slug, role.name, role.signalTerms, index + 1),
    ),
  );
}
