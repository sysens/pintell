import type { ExpertInput, TermKind } from '@pintell/contracts';
import { sanitizeNoticeHtml } from '@pintell/domain/tenders';

import { AppError } from '../../../common/errors/app-error.js';
import { invalidField } from '../shared/errors.js';
import { isUuid } from '../shared/ids.js';
import type {
  ExpertWriterRepository,
  ExpertFields,
  ProfileWrite,
} from './expert-writer.repository.js';
import { canonicalLinkedinUrl, expertNameKey } from './identity.js';

export type InputLookups = Pick<ExpertWriterRepository, 'category' | 'terms' | 'roleSlugs'>;

export interface ExpertWritePlan {
  readonly fields: Omit<ExpertFields, 'photoKey'>;
  readonly profile: ProfileWrite;
}

interface TermReference {
  readonly path: string;
  readonly id: string;
  readonly kind: TermKind;
}

/** Every vocabulary value the input points at, with the kind it must have. */
function termReferences(input: ExpertInput): TermReference[] {
  const references: TermReference[] = [];
  const add = (path: string, id: string | null, kind: TermKind): void => {
    if (id !== null) {
      references.push({ path, id, kind });
    }
  };
  input.jobIds.forEach((id, index) => {
    add(`jobIds.${index}`, id, 'job');
  });
  input.skillIds.forEach((id, index) => {
    add(`skillIds.${index}`, id, 'skill');
  });
  input.experiences.forEach((row, index) => {
    add(`experiences.${index}.companyId`, row.companyId, 'organization');
    add(`experiences.${index}.jobTitleId`, row.jobTitleId, 'job');
    add(`experiences.${index}.regionId`, row.regionId, 'region');
  });
  input.educations.forEach((row, index) => {
    add(`educations.${index}.institutionId`, row.institutionId, 'organization');
  });
  input.languages.forEach((row, index) => {
    add(`languages.${index}.languageId`, row.languageId, 'language');
  });
  input.organizations.forEach((row, index) => {
    add(`organizations.${index}.organizationId`, row.organizationId, 'organization');
  });
  input.certificates.forEach((row, index) => {
    add(`certificates.${index}.certificateId`, row.certificateId, 'certificate');
    add(`certificates.${index}.issuerId`, row.issuerId, 'organization');
  });
  return references;
}

function unique<Value>(values: readonly Value[]): Value[] {
  return [...new Set(values)];
}

/** Rich text from the console editor, through the notice allow-list; empty is none. */
function sanitizedHtml(html: string | null): string | null {
  if (html === null) {
    return null;
  }
  const clean = sanitizeNoticeHtml(html);
  return clean === '' ? null : clean;
}

/**
 * Validates an expert input and turns it into rows. The category is checked
 * first (legacy serializer order): a new profile needs an active one, while a
 * profile that already carries a since-deactivated category may keep it.
 * Roles are derived from the jobs' taxonomy roles (legacy D70), plus any
 * role slugs sent explicitly.
 */
export async function planExpertWrite(
  input: ExpertInput,
  lookups: InputLookups,
  current: { readonly categoryId: string } | null,
): Promise<ExpertWritePlan> {
  const category = isUuid(input.categoryId) ? await lookups.category(input.categoryId) : null;
  if (category === null) {
    throw invalidField('categoryId', 'not_found', 'Choose an existing category.');
  }
  if (!category.isActive && current?.categoryId !== category.id) {
    throw new AppError('category_inactive', 409, 'This category is inactive; choose another one.');
  }
  const identityKey = expertNameKey(input.fullName);
  if (identityKey === null) {
    throw invalidField('fullName', 'invalid_string', 'A name needs at least one letter or digit.');
  }
  let linkedinUrl: string | null = null;
  if (input.linkedinUrl !== null) {
    const canonical = canonicalLinkedinUrl(input.linkedinUrl);
    if (!canonical.ok) {
      throw invalidField('linkedinUrl', canonical.reason, 'Expected a LinkedIn profile link.');
    }
    linkedinUrl = canonical.url;
  }

  const references = termReferences(input);
  const found = new Map(
    (await lookups.terms(unique(references.map((ref) => ref.id).filter(isUuid)))).map((term) => [
      term.id,
      term,
    ]),
  );
  for (const reference of references) {
    const term = found.get(reference.id);
    if (term === undefined) {
      throw invalidField(reference.path, 'not_found', 'This vocabulary value does not exist.');
    }
    if (term.kind !== reference.kind) {
      throw invalidField(
        reference.path,
        'wrong_kind',
        `Expected a value of kind ${reference.kind}.`,
      );
    }
  }
  const seenLanguages = new Set<string>();
  input.languages.forEach((row, index) => {
    if (seenLanguages.has(row.languageId)) {
      throw invalidField(
        `languages.${index}.languageId`,
        'duplicate',
        'A language is listed once.',
      );
    }
    seenLanguages.add(row.languageId);
  });
  const explicitRoles = unique(input.roleSlugs);
  const knownRoles = await lookups.roleSlugs(explicitRoles);
  explicitRoles.forEach((slug, index) => {
    if (!knownRoles.has(slug)) {
      throw invalidField(`roleSlugs.${index}`, 'not_found', 'Expected a role of the taxonomy.');
    }
  });
  const jobTerms = [...input.jobIds, ...input.experiences.flatMap((row) => row.jobTitleId ?? [])];
  const derivedRoles = jobTerms.flatMap((id) => found.get(id)?.roleSlug ?? []);

  return {
    fields: {
      fullName: input.fullName,
      identityKey,
      briefInfo: input.briefInfo,
      about: input.about,
      contactInfo: input.contactInfo,
      categoryId: category.id,
      linkedinUrl,
    },
    profile: {
      termIds: unique([...input.jobIds, ...input.skillIds]),
      typeSlugs: unique([...explicitRoles, ...derivedRoles]),
      experiences: input.experiences.map((row) => ({
        organizationTermId: row.companyId,
        jobTermId: row.jobTitleId,
        regionTermId: row.regionId,
        startDate: row.startDate,
        endDate: row.endDate,
        informationHtml: sanitizedHtml(row.informationHtml),
      })),
      educations: input.educations.map((row) => ({
        institutionTermId: row.institutionId,
        degree: row.degree,
        fieldOfStudy: row.fieldOfStudy,
        grade: row.grade,
        description: row.description,
        startDate: row.startDate,
        endDate: row.endDate,
      })),
      languages: input.languages.map((row) => ({
        languageTermId: row.languageId,
        level: row.level,
        proficiency: row.proficiency,
      })),
      organizations: input.organizations.map((row) => ({
        organizationTermId: row.organizationId,
        startDate: row.startDate,
        endDate: row.endDate,
      })),
      certifications: input.certificates.map((row) => ({
        certificateTermId: row.certificateId,
        issuerTermId: row.issuerId,
        issuedOn: row.issuedOn,
        credentialId: row.credentialId,
        purpose: row.purpose,
      })),
    },
  };
}
