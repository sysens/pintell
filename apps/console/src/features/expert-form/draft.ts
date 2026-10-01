import type {
  CefrLevel,
  ConsoleExpert,
  Degree,
  LanguageProficiency,
  NamedRef,
} from '@pintell/contracts';

/**
 * The expert form's working copy. Text fields hold what the operator typed ('' when empty,
 * dates as the date input's `YYYY-MM-DD`); vocabulary values are `NamedRef`s so chips can
 * show names. `to-body.ts` turns it into the contract body.
 */

let rowSequence = 0;

/** A client-side key, so each row keeps its inputs and problems when rows are removed. */
export function nextRowKey(): string {
  rowSequence += 1;
  return `row-${String(rowSequence)}`;
}

export interface ExperienceDraft {
  key: string;
  company: NamedRef | null;
  jobTitle: NamedRef | null;
  region: NamedRef | null;
  startDate: string;
  /** Empty while the engagement is ongoing. */
  endDate: string;
  /** Editor HTML; null when the editor is empty. */
  informationHtml: string | null;
}

export interface EducationDraft {
  key: string;
  degree: Degree | null;
  institution: NamedRef | null;
  fieldOfStudy: string;
  startDate: string;
  endDate: string;
  grade: string;
  description: string;
}

export interface LanguageDraft {
  key: string;
  language: NamedRef | null;
  level: CefrLevel | null;
  proficiency: LanguageProficiency | null;
}

export interface MembershipDraft {
  key: string;
  organization: NamedRef | null;
  startDate: string;
  endDate: string;
}

export interface CertificateDraft {
  key: string;
  certificate: NamedRef | null;
  issuer: NamedRef | null;
  issuedOn: string;
  credentialId: string;
  purpose: string;
}

export interface ExpertDraft {
  fullName: string;
  categoryId: string | null;
  /** The stored photo, or a freshly uploaded one; null removes the photo. */
  photoKey: string | null;
  briefInfo: string;
  about: string;
  contactInfo: string;
  linkedinUrl: string;
  jobs: NamedRef[];
  skills: NamedRef[];
  experiences: ExperienceDraft[];
  educations: EducationDraft[];
  languages: LanguageDraft[];
  organizations: MembershipDraft[];
  certificates: CertificateDraft[];
}

export const ROW_SECTIONS = [
  'experiences',
  'educations',
  'languages',
  'organizations',
  'certificates',
] as const;
export type RowSection = (typeof ROW_SECTIONS)[number];

export function newExperience(): ExperienceDraft {
  return {
    key: nextRowKey(),
    company: null,
    jobTitle: null,
    region: null,
    startDate: '',
    endDate: '',
    informationHtml: null,
  };
}

export function newEducation(): EducationDraft {
  return {
    key: nextRowKey(),
    degree: null,
    institution: null,
    fieldOfStudy: '',
    startDate: '',
    endDate: '',
    grade: '',
    description: '',
  };
}

export function newLanguage(): LanguageDraft {
  return { key: nextRowKey(), language: null, level: null, proficiency: null };
}

export function newMembership(): MembershipDraft {
  return { key: nextRowKey(), organization: null, startDate: '', endDate: '' };
}

export function newCertificate(): CertificateDraft {
  return {
    key: nextRowKey(),
    certificate: null,
    issuer: null,
    issuedOn: '',
    credentialId: '',
    purpose: '',
  };
}

export function emptyDraft(categoryId: string | null): ExpertDraft {
  return {
    fullName: '',
    categoryId,
    photoKey: null,
    briefInfo: '',
    about: '',
    contactInfo: '',
    linkedinUrl: '',
    jobs: [],
    skills: [],
    experiences: [],
    educations: [],
    languages: [],
    organizations: [],
    certificates: [],
  };
}

const ref = (value: NamedRef | null): NamedRef | null =>
  value === null ? null : { id: value.id, name: value.name };

/** The saved profile as a draft; the photo key is kept so saving leaves the photo alone. */
export function draftFromExpert(expert: ConsoleExpert): ExpertDraft {
  return {
    fullName: expert.fullName,
    categoryId: expert.category?.id ?? null,
    photoKey: expert.photoKey,
    briefInfo: expert.briefInfo ?? '',
    about: expert.about ?? '',
    contactInfo: expert.contactInfo ?? '',
    linkedinUrl: expert.linkedinUrl ?? '',
    jobs: expert.jobs.map((job) => ({ id: job.id, name: job.name })),
    skills: expert.skills.map((skill) => ({ id: skill.id, name: skill.name })),
    experiences: expert.experiences.map((row) => ({
      key: nextRowKey(),
      company: ref(row.company),
      jobTitle: ref(row.jobTitle),
      region: ref(row.region),
      startDate: row.startDate ?? '',
      endDate: row.endDate ?? '',
      informationHtml: row.informationHtml,
    })),
    educations: expert.educations.map((row) => ({
      key: nextRowKey(),
      degree: row.degree,
      institution: ref(row.institution),
      fieldOfStudy: row.fieldOfStudy ?? '',
      startDate: row.startDate ?? '',
      endDate: row.endDate ?? '',
      grade: row.grade ?? '',
      description: row.description ?? '',
    })),
    languages: expert.languages.map((row) => ({
      key: nextRowKey(),
      language: ref(row.language),
      level: row.level,
      proficiency: row.proficiency,
    })),
    organizations: expert.organizations.map((row) => ({
      key: nextRowKey(),
      organization: ref(row.organization),
      startDate: row.startDate ?? '',
      endDate: row.endDate ?? '',
    })),
    certificates: expert.certificates.map((row) => ({
      key: nextRowKey(),
      certificate: ref(row.certificate),
      issuer: ref(row.issuer),
      issuedOn: row.issuedOn ?? '',
      credentialId: row.credentialId ?? '',
      purpose: row.purpose ?? '',
    })),
  };
}
