import { z } from 'zod';

import { cefrLevelSchema, degreeSchema, languageProficiencySchema } from '../../enums/platform.js';
import {
  httpUrlSchema,
  idSchema,
  isoDateSchema,
  isoDateTimeSchema,
  localizedTextSchema,
  namedRefSchema,
  slugSchema,
} from '../common.js';

/** A role of the two-level expert taxonomy, with its family. */
export const expertRoleRefSchema = z.object({
  slug: slugSchema,
  name: localizedTextSchema,
  familySlug: slugSchema,
  familyName: localizedTextSchema,
});
export type ExpertRoleRef = z.infer<typeof expertRoleRefSchema>;

export const expertExperienceSchema = z.object({
  company: namedRefSchema.nullable(),
  jobTitle: namedRefSchema.nullable(),
  region: namedRefSchema.nullable(),
  startDate: isoDateSchema.nullable(),
  /** Null while the engagement is ongoing. */
  endDate: isoDateSchema.nullable(),
  /** Sanitised HTML; rendered through SafeHtml. */
  informationHtml: z.string().nullable(),
});
export type ExpertExperience = z.infer<typeof expertExperienceSchema>;

export const expertEducationSchema = z.object({
  degree: degreeSchema.nullable(),
  institution: namedRefSchema.nullable(),
  fieldOfStudy: z.string().nullable(),
  startDate: isoDateSchema.nullable(),
  endDate: isoDateSchema.nullable(),
  grade: z.string().nullable(),
  description: z.string().nullable(),
});
export type ExpertEducation = z.infer<typeof expertEducationSchema>;

export const expertLanguageSchema = z.object({
  language: namedRefSchema,
  level: cefrLevelSchema.nullable(),
  proficiency: languageProficiencySchema.nullable(),
});
export type ExpertLanguage = z.infer<typeof expertLanguageSchema>;

export const expertMembershipSchema = z.object({
  organization: namedRefSchema,
  startDate: isoDateSchema.nullable(),
  endDate: isoDateSchema.nullable(),
});
export type ExpertMembership = z.infer<typeof expertMembershipSchema>;

export const expertCertificateSchema = z.object({
  certificate: namedRefSchema,
  issuer: namedRefSchema.nullable(),
  issuedOn: isoDateSchema.nullable(),
  credentialId: z.string().nullable(),
  purpose: z.string().nullable(),
});
export type ExpertCertificate = z.infer<typeof expertCertificateSchema>;

/**
 * One person in the directory. Curated, not extracted: a suggestion of who
 * might fill a position, never a claim about a tender. Values point at shared
 * vocabularies, so a company or a language is the same value on every profile.
 */
export const expertSchema = z.object({
  id: idSchema,
  fullName: z.string(),
  photoUrl: httpUrlSchema.nullable(),
  briefInfo: z.string().nullable(),
  about: z.string().nullable(),
  contactInfo: z.string().nullable(),
  linkedinUrl: httpUrlSchema.nullable(),
  category: namedRefSchema.nullable(),
  roles: z.array(expertRoleRefSchema),
  jobs: z.array(namedRefSchema),
  skills: z.array(namedRefSchema),
  experiences: z.array(expertExperienceSchema),
  educations: z.array(expertEducationSchema),
  languages: z.array(expertLanguageSchema),
  organizations: z.array(expertMembershipSchema),
  certificates: z.array(expertCertificateSchema),
  /** Whole years covered by dated experience, overlaps merged. */
  experienceYears: z.number().int().nonnegative().nullable(),
  createdAt: isoDateTimeSchema,
  updatedAt: isoDateTimeSchema,
});
export type Expert = z.infer<typeof expertSchema>;

/** The compact row the directory list and candidate panels render. */
export const expertCardSchema = expertSchema
  .pick({
    id: true,
    fullName: true,
    photoUrl: true,
    briefInfo: true,
    category: true,
    roles: true,
    experienceYears: true,
    updatedAt: true,
  })
  .extend({
    languages: z.array(namedRefSchema),
  });
export type ExpertCard = z.infer<typeof expertCardSchema>;

/** The most recent engagement on a profile; `ongoing` when it has no end date. */
export const expertLatestJobSchema = expertExperienceSchema
  .pick({ company: true, jobTitle: true, region: true })
  .extend({ ongoing: z.boolean() });
export type ExpertLatestJob = z.infer<typeof expertLatestJobSchema>;

/**
 * A member directory card: what a vendor checks first (legacy L-55) — latest
 * job, jobs, skills, languages with their level, the highest degree and the
 * LinkedIn profile. Every job, skill and language on it is also a filter value.
 */
export const expertDirectoryCardSchema = expertCardSchema.extend({
  jobs: z.array(namedRefSchema),
  skills: z.array(namedRefSchema),
  languages: z.array(expertLanguageSchema),
  latestJob: expertLatestJobSchema.nullable(),
  /** The highest degree held, with where and what it was in. */
  degree: expertEducationSchema
    .pick({ degree: true, institution: true, fieldOfStudy: true })
    .nullable(),
  linkedinUrl: httpUrlSchema.nullable(),
});
export type ExpertDirectoryCard = z.infer<typeof expertDirectoryCardSchema>;
