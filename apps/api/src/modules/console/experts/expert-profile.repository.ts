import { Injectable } from '@nestjs/common';
import type {
  CefrLevel,
  Degree,
  LanguageProficiency,
  NamedRef,
  TermKind,
} from '@pintell/contracts';
import type { DatabaseHandle } from '@pintell/db';
import {
  expertCertifications,
  expertEducations,
  expertExperiences,
  expertLanguages,
  expertOrganizations,
  expertTermLinks,
  terms,
} from '@pintell/db/schema';
import { asc, eq, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';

import { InjectDatabase } from '../../../infrastructure/database/database.module.js';

const firstTerm = alias(terms, 'first_term');
const secondTerm = alias(terms, 'second_term');
const thirdTerm = alias(terms, 'third_term');

/** `{ id, name }` of an optional term join, or null when the reference is empty. */
function ref(id: string | null, name: string | null): NamedRef | null {
  return id === null || name === null ? null : { id, name };
}

export interface ProfileRelations {
  readonly terms: { readonly kind: TermKind; readonly ref: NamedRef }[];
  readonly experiences: {
    readonly company: NamedRef | null;
    readonly jobTitle: NamedRef | null;
    readonly region: NamedRef | null;
    readonly startDate: string | null;
    readonly endDate: string | null;
    readonly informationHtml: string | null;
  }[];
  readonly educations: {
    readonly degree: Degree | null;
    readonly institution: NamedRef | null;
    readonly fieldOfStudy: string | null;
    readonly startDate: string | null;
    readonly endDate: string | null;
    readonly grade: string | null;
    readonly description: string | null;
  }[];
  readonly languages: {
    readonly language: NamedRef;
    readonly level: CefrLevel | null;
    readonly proficiency: LanguageProficiency | null;
  }[];
  readonly organizations: {
    readonly organization: NamedRef;
    readonly startDate: string | null;
    readonly endDate: string | null;
  }[];
  readonly certificates: {
    readonly certificate: NamedRef;
    readonly issuer: NamedRef | null;
    readonly issuedOn: string | null;
    readonly credentialId: string | null;
    readonly purpose: string | null;
  }[];
}

/** The dated profile rows of one expert, each vocabulary value with its name. */
@Injectable()
export class ExpertProfileRepository {
  constructor(@InjectDatabase() private readonly database: DatabaseHandle) {}

  async relations(expertId: string): Promise<ProfileRelations> {
    const db = this.database.db;
    const [linkedTerms, experiences, educations, languages, organizations, certificates] =
      await Promise.all([
        db
          .select({ id: terms.id, kind: terms.kind, name: terms.name })
          .from(expertTermLinks)
          .innerJoin(terms, eq(terms.id, expertTermLinks.termId))
          .where(eq(expertTermLinks.expertId, expertId))
          .orderBy(sql`lower(${terms.name})`),
        db
          .select({
            companyId: firstTerm.id,
            companyName: firstTerm.name,
            jobId: secondTerm.id,
            jobName: secondTerm.name,
            regionId: thirdTerm.id,
            regionName: thirdTerm.name,
            startDate: expertExperiences.startDate,
            endDate: expertExperiences.endDate,
            informationHtml: expertExperiences.informationHtml,
          })
          .from(expertExperiences)
          .leftJoin(firstTerm, eq(firstTerm.id, expertExperiences.organizationTermId))
          .leftJoin(secondTerm, eq(secondTerm.id, expertExperiences.jobTermId))
          .leftJoin(thirdTerm, eq(thirdTerm.id, expertExperiences.regionTermId))
          .where(eq(expertExperiences.expertId, expertId))
          .orderBy(asc(expertExperiences.ordinal)),
        db
          .select({
            degree: expertEducations.degree,
            institutionId: firstTerm.id,
            institutionName: firstTerm.name,
            fieldOfStudy: expertEducations.fieldOfStudy,
            startDate: expertEducations.startDate,
            endDate: expertEducations.endDate,
            grade: expertEducations.grade,
            description: expertEducations.description,
          })
          .from(expertEducations)
          .leftJoin(firstTerm, eq(firstTerm.id, expertEducations.institutionTermId))
          .where(eq(expertEducations.expertId, expertId))
          .orderBy(asc(expertEducations.ordinal)),
        db
          .select({
            id: terms.id,
            name: terms.name,
            level: expertLanguages.level,
            proficiency: expertLanguages.proficiency,
          })
          .from(expertLanguages)
          .innerJoin(terms, eq(terms.id, expertLanguages.languageTermId))
          .where(eq(expertLanguages.expertId, expertId))
          .orderBy(asc(expertLanguages.ordinal)),
        db
          .select({
            id: terms.id,
            name: terms.name,
            startDate: expertOrganizations.startDate,
            endDate: expertOrganizations.endDate,
          })
          .from(expertOrganizations)
          .innerJoin(terms, eq(terms.id, expertOrganizations.organizationTermId))
          .where(eq(expertOrganizations.expertId, expertId))
          .orderBy(asc(expertOrganizations.ordinal)),
        db
          .select({
            id: terms.id,
            name: terms.name,
            issuerId: firstTerm.id,
            issuerName: firstTerm.name,
            issuedOn: expertCertifications.issuedOn,
            credentialId: expertCertifications.credentialId,
            purpose: expertCertifications.purpose,
          })
          .from(expertCertifications)
          .innerJoin(terms, eq(terms.id, expertCertifications.certificateTermId))
          .leftJoin(firstTerm, eq(firstTerm.id, expertCertifications.issuerTermId))
          .where(eq(expertCertifications.expertId, expertId))
          .orderBy(asc(expertCertifications.ordinal)),
      ]);
    return {
      terms: linkedTerms.map((term) => ({
        kind: term.kind,
        ref: { id: term.id, name: term.name },
      })),
      experiences: experiences.map((row) => ({
        company: ref(row.companyId, row.companyName),
        jobTitle: ref(row.jobId, row.jobName),
        region: ref(row.regionId, row.regionName),
        startDate: row.startDate,
        endDate: row.endDate,
        informationHtml: row.informationHtml,
      })),
      educations: educations.map((row) => ({
        degree: row.degree,
        institution: ref(row.institutionId, row.institutionName),
        fieldOfStudy: row.fieldOfStudy,
        startDate: row.startDate,
        endDate: row.endDate,
        grade: row.grade,
        description: row.description,
      })),
      languages: languages.map((row) => ({
        language: { id: row.id, name: row.name },
        level: row.level,
        proficiency: row.proficiency,
      })),
      organizations: organizations.map((row) => ({
        organization: { id: row.id, name: row.name },
        startDate: row.startDate,
        endDate: row.endDate,
      })),
      certificates: certificates.map((row) => ({
        certificate: { id: row.id, name: row.name },
        issuer: ref(row.issuerId, row.issuerName),
        issuedOn: row.issuedOn,
        credentialId: row.credentialId,
        purpose: row.purpose,
      })),
    };
  }
}
