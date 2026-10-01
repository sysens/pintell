import type {
  ConsoleExpert,
  ExpertCard,
  ExpertRoleRef,
  Locale,
  LocalizedText,
} from '@pintell/contracts';

import { safeHttpUrl } from '../shared/sql.js';
import type { ProfileRelations } from './expert-profile.repository.js';
import type {
  ExpertCardRow,
  ExpertRow,
  LanguageLinkRow,
  LocalizedNames,
  RoleLinkRow,
} from './experts.repository.js';

export function localized(names: LocalizedNames): LocalizedText {
  return { uz: names.nameUz, en: names.nameEn, ru: names.nameRu };
}

export function nameIn(names: LocalizedNames, locale: Locale): string {
  return localized(names)[locale];
}

function roleRefs(roles: readonly RoleLinkRow[], expertId: string): ExpertRoleRef[] {
  return roles
    .filter((role) => role.expertId === expertId)
    .map((role) => ({
      slug: role.slug,
      name: localized(role.role),
      familySlug: role.familySlug,
      familyName: localized(role.family),
    }));
}

export interface CardContext {
  readonly roles: readonly RoleLinkRow[];
  readonly languages: readonly LanguageLinkRow[];
  readonly photoUrls: ReadonlyMap<string, string | null>;
  readonly locale: Locale;
}

export function toExpertCard(row: ExpertCardRow, context: CardContext): ExpertCard {
  return {
    id: row.id,
    fullName: row.fullName,
    photoUrl: safeHttpUrl(context.photoUrls.get(row.id) ?? null),
    briefInfo: row.briefInfo,
    category:
      row.category === null
        ? null
        : { id: row.categoryId, name: nameIn(row.category, context.locale) },
    roles: roleRefs(context.roles, row.id),
    experienceYears: row.experienceYears === null ? null : Math.max(0, row.experienceYears),
    updatedAt: row.updatedAt.toISOString(),
    languages: context.languages
      .filter((language) => language.expertId === row.id)
      .map((language) => ({ id: language.termId, name: language.name })),
  };
}

/** The full profile as operators edit it. */
export function toConsoleExpert(
  row: ExpertRow,
  relations: ProfileRelations,
  context: CardContext,
): ConsoleExpert {
  const card = toExpertCard(row, context);
  return {
    id: row.id,
    fullName: row.fullName,
    photoUrl: card.photoUrl,
    photoKey: row.photoKey,
    briefInfo: row.briefInfo,
    about: row.about,
    contactInfo: row.contactInfo,
    linkedinUrl: safeHttpUrl(row.linkedinUrl),
    category: card.category,
    roles: card.roles,
    jobs: relations.terms.filter((term) => term.kind === 'job').map((term) => term.ref),
    skills: relations.terms.filter((term) => term.kind === 'skill').map((term) => term.ref),
    experiences: relations.experiences,
    educations: relations.educations,
    languages: relations.languages,
    organizations: relations.organizations,
    certificates: relations.certificates,
    experienceYears: card.experienceYears,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    addedBy: row.addedById === null ? null : { id: row.addedById, name: row.addedByName },
  };
}
