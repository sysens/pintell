import type { SaveExpertInput } from '@pintell/api-client';
import type {
  CefrLevel,
  Degree,
  ExpertInput,
  LanguageProficiency,
  NamedRef,
} from '@pintell/contracts';

import type {
  CertificateDraft,
  EducationDraft,
  ExperienceDraft,
  ExpertDraft,
  LanguageDraft,
  MembershipDraft,
  RowSection,
} from './draft';

/**
 * The request body before the contract has checked it: the same fields as
 * `expertInputSchema`, except that a required vocabulary value may still be missing.
 */
export interface ExpertBodyCandidate {
  fullName: string;
  categoryId: string | null;
  photoKey: string | null;
  briefInfo: string | null;
  about: string | null;
  contactInfo: string | null;
  linkedinUrl: string | null;
  jobIds: string[];
  skillIds: string[];
  experiences: {
    companyId: string | null;
    jobTitleId: string | null;
    regionId: string | null;
    startDate: string | null;
    endDate: string | null;
    informationHtml: string | null;
  }[];
  educations: {
    degree: Degree | null;
    institutionId: string | null;
    fieldOfStudy: string | null;
    startDate: string | null;
    endDate: string | null;
    grade: string | null;
    description: string | null;
  }[];
  languages: {
    languageId: string | null;
    level: CefrLevel | null;
    proficiency: LanguageProficiency | null;
  }[];
  organizations: {
    organizationId: string | null;
    startDate: string | null;
    endDate: string | null;
  }[];
  certificates: {
    certificateId: string | null;
    issuerId: string | null;
    issuedOn: string | null;
    credentialId: string | null;
    purpose: string | null;
  }[];
}

export interface PreparedDraft {
  candidate: ExpertBodyCandidate;
  /** The draft row behind each candidate row, so a problem can be shown on its row. */
  rowKeys: Record<RowSection, string[]>;
}

/** Trimmed text, or null when nothing is left (the contract refuses empty strings). */
export function textOrNull(value: string): string | null {
  const trimmed = value.trim();
  return trimmed === '' ? null : trimmed;
}

const dateOrNull = (value: string): string | null => (value === '' ? null : value);
const idOf = (value: NamedRef | null): string | null => value?.id ?? null;

/** Editor HTML with no visible text (`<p></p>`, a lone `&nbsp;`) counts as empty. */
export function richTextOrNull(html: string | null): string | null {
  if (html === null) {
    return null;
  }
  const text = html
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;|\xa0/g, ' ')
    .trim();
  return text === '' ? null : html;
}

// A row nobody typed into (an untouched "Add language") is dropped, not reported as a mistake.
const blank = {
  experience: (row: ExperienceDraft) =>
    row.company === null &&
    row.jobTitle === null &&
    row.region === null &&
    row.startDate === '' &&
    row.endDate === '' &&
    richTextOrNull(row.informationHtml) === null,
  education: (row: EducationDraft) =>
    row.degree === null &&
    row.institution === null &&
    row.startDate === '' &&
    row.endDate === '' &&
    [row.fieldOfStudy, row.grade, row.description].every((text) => text.trim() === ''),
  language: (row: LanguageDraft) =>
    row.language === null && row.level === null && row.proficiency === null,
  membership: (row: MembershipDraft) =>
    row.organization === null && row.startDate === '' && row.endDate === '',
  certificate: (row: CertificateDraft) =>
    row.certificate === null &&
    row.issuer === null &&
    row.issuedOn === '' &&
    row.credentialId.trim() === '' &&
    row.purpose.trim() === '',
};

/** Drops blank rows and maps the draft onto the contract's field names and value types. */
export function prepareDraft(draft: ExpertDraft): PreparedDraft {
  const experiences = draft.experiences.filter((row) => !blank.experience(row));
  const educations = draft.educations.filter((row) => !blank.education(row));
  const languages = draft.languages.filter((row) => !blank.language(row));
  const organizations = draft.organizations.filter((row) => !blank.membership(row));
  const certificates = draft.certificates.filter((row) => !blank.certificate(row));
  return {
    candidate: {
      fullName: draft.fullName.trim(),
      categoryId: draft.categoryId,
      photoKey: draft.photoKey,
      briefInfo: textOrNull(draft.briefInfo),
      about: textOrNull(draft.about),
      contactInfo: textOrNull(draft.contactInfo),
      linkedinUrl: textOrNull(draft.linkedinUrl),
      jobIds: draft.jobs.map((job) => job.id),
      skillIds: draft.skills.map((skill) => skill.id),
      experiences: experiences.map((row) => ({
        companyId: idOf(row.company),
        jobTitleId: idOf(row.jobTitle),
        regionId: idOf(row.region),
        startDate: dateOrNull(row.startDate),
        endDate: dateOrNull(row.endDate),
        informationHtml: richTextOrNull(row.informationHtml),
      })),
      educations: educations.map((row) => ({
        degree: row.degree,
        institutionId: idOf(row.institution),
        fieldOfStudy: textOrNull(row.fieldOfStudy),
        startDate: dateOrNull(row.startDate),
        endDate: dateOrNull(row.endDate),
        grade: textOrNull(row.grade),
        description: textOrNull(row.description),
      })),
      languages: languages.map((row) => ({
        languageId: idOf(row.language),
        level: row.level,
        proficiency: row.proficiency,
      })),
      organizations: organizations.map((row) => ({
        organizationId: idOf(row.organization),
        startDate: dateOrNull(row.startDate),
        endDate: dateOrNull(row.endDate),
      })),
      certificates: certificates.map((row) => ({
        certificateId: idOf(row.certificate),
        issuerId: idOf(row.issuer),
        issuedOn: dateOrNull(row.issuedOn),
        credentialId: textOrNull(row.credentialId),
        purpose: textOrNull(row.purpose),
      })),
    },
    rowKeys: {
      experiences: experiences.map((row) => row.key),
      educations: educations.map((row) => row.key),
      languages: languages.map((row) => row.key),
      organizations: organizations.map((row) => row.key),
      certificates: certificates.map((row) => row.key),
    },
  };
}

/**
 * The full-replace body from the contract's parsed input. Every field is sent except
 * `roleSlugs`: roles are derived from the jobs by the API (legacy D70).
 */
export function toRequestBody(input: ExpertInput): SaveExpertInput {
  return {
    fullName: input.fullName,
    categoryId: input.categoryId,
    photoKey: input.photoKey,
    briefInfo: input.briefInfo,
    about: input.about,
    contactInfo: input.contactInfo,
    linkedinUrl: input.linkedinUrl,
    jobIds: input.jobIds,
    skillIds: input.skillIds,
    experiences: input.experiences,
    educations: input.educations,
    languages: input.languages,
    organizations: input.organizations,
    certificates: input.certificates,
  };
}
