import { Injectable } from '@nestjs/common';
import type { CefrLevel, Degree, LanguageProficiency, TermKind } from '@pintell/contracts';
import type { DatabaseHandle } from '@pintell/db';
import {
  expertCategories,
  expertCertifications,
  expertEducations,
  expertExperiences,
  expertLanguages,
  expertOrganizations,
  experts,
  expertTermLinks,
  terms,
} from '@pintell/db/schema';
import { asc, eq, inArray } from 'drizzle-orm';

import { InjectDatabase } from '../../infrastructure/database/database.module.js';

export interface ProfileHead {
  readonly id: string;
  readonly fullName: string;
  readonly photoKey: string | null;
  readonly briefInfo: string | null;
  readonly about: string | null;
  readonly contactInfo: string | null;
  readonly linkedinUrl: string | null;
  readonly categoryId: string;
  readonly categoryNameEn: string | null;
  readonly categoryNameUz: string | null;
  readonly categoryNameRu: string | null;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

export interface ProfileRows {
  readonly termLinks: readonly {
    readonly termId: string;
    readonly kind: TermKind;
    readonly name: string;
  }[];
  readonly experiences: readonly {
    readonly organizationTermId: string | null;
    readonly jobTermId: string | null;
    readonly regionTermId: string | null;
    readonly startDate: string | null;
    readonly endDate: string | null;
    readonly informationHtml: string | null;
  }[];
  readonly educations: readonly {
    readonly degree: Degree | null;
    readonly institutionTermId: string | null;
    readonly fieldOfStudy: string | null;
    readonly startDate: string | null;
    readonly endDate: string | null;
    readonly grade: string | null;
    readonly description: string | null;
  }[];
  readonly languages: readonly {
    readonly languageTermId: string;
    readonly level: CefrLevel | null;
    readonly proficiency: LanguageProficiency | null;
  }[];
  readonly memberships: readonly {
    readonly organizationTermId: string;
    readonly startDate: string | null;
    readonly endDate: string | null;
  }[];
  readonly certificates: readonly {
    readonly certificateTermId: string;
    readonly issuerTermId: string | null;
    readonly issuedOn: string | null;
    readonly credentialId: string | null;
    readonly purpose: string | null;
  }[];
}

/** One expert's whole profile: the head row and every dated row, in their stored order. */
@Injectable()
export class ExpertProfileRepository {
  constructor(@InjectDatabase() private readonly database: DatabaseHandle) {}

  async head(expertId: string): Promise<ProfileHead | null> {
    const [row] = await this.database.db
      .select({
        id: experts.id,
        fullName: experts.fullName,
        photoKey: experts.photoKey,
        briefInfo: experts.briefInfo,
        about: experts.about,
        contactInfo: experts.contactInfo,
        linkedinUrl: experts.linkedinUrl,
        categoryId: experts.categoryId,
        categoryNameEn: expertCategories.nameEn,
        categoryNameUz: expertCategories.nameUz,
        categoryNameRu: expertCategories.nameRu,
        createdAt: experts.createdAt,
        updatedAt: experts.updatedAt,
      })
      .from(experts)
      .leftJoin(expertCategories, eq(expertCategories.id, experts.categoryId))
      .where(eq(experts.id, expertId))
      .limit(1);
    return row ?? null;
  }

  async rows(expertId: string): Promise<ProfileRows> {
    const db = this.database.db;
    const [termLinks, experiences, educations, languages, memberships, certificates] =
      await Promise.all([
        db
          .select({ termId: terms.id, kind: terms.kind, name: terms.name })
          .from(expertTermLinks)
          .innerJoin(terms, eq(terms.id, expertTermLinks.termId))
          .where(eq(expertTermLinks.expertId, expertId))
          .orderBy(asc(terms.name)),
        db
          .select({
            organizationTermId: expertExperiences.organizationTermId,
            jobTermId: expertExperiences.jobTermId,
            regionTermId: expertExperiences.regionTermId,
            startDate: expertExperiences.startDate,
            endDate: expertExperiences.endDate,
            informationHtml: expertExperiences.informationHtml,
          })
          .from(expertExperiences)
          .where(eq(expertExperiences.expertId, expertId))
          .orderBy(asc(expertExperiences.ordinal)),
        db
          .select({
            degree: expertEducations.degree,
            institutionTermId: expertEducations.institutionTermId,
            fieldOfStudy: expertEducations.fieldOfStudy,
            startDate: expertEducations.startDate,
            endDate: expertEducations.endDate,
            grade: expertEducations.grade,
            description: expertEducations.description,
          })
          .from(expertEducations)
          .where(eq(expertEducations.expertId, expertId))
          .orderBy(asc(expertEducations.ordinal)),
        db
          .select({
            languageTermId: expertLanguages.languageTermId,
            level: expertLanguages.level,
            proficiency: expertLanguages.proficiency,
          })
          .from(expertLanguages)
          .where(eq(expertLanguages.expertId, expertId))
          .orderBy(asc(expertLanguages.ordinal)),
        db
          .select({
            organizationTermId: expertOrganizations.organizationTermId,
            startDate: expertOrganizations.startDate,
            endDate: expertOrganizations.endDate,
          })
          .from(expertOrganizations)
          .where(eq(expertOrganizations.expertId, expertId))
          .orderBy(asc(expertOrganizations.ordinal)),
        db
          .select({
            certificateTermId: expertCertifications.certificateTermId,
            issuerTermId: expertCertifications.issuerTermId,
            issuedOn: expertCertifications.issuedOn,
            credentialId: expertCertifications.credentialId,
            purpose: expertCertifications.purpose,
          })
          .from(expertCertifications)
          .where(eq(expertCertifications.expertId, expertId))
          .orderBy(asc(expertCertifications.ordinal)),
      ]);
    return { termLinks, experiences, educations, languages, memberships, certificates };
  }

  /** Names of the vocabulary values the rows point at. */
  async termNames(termIds: readonly string[]): Promise<Map<string, string>> {
    if (termIds.length === 0) {
      return new Map();
    }
    const rows = await this.database.db
      .select({ id: terms.id, name: terms.name })
      .from(terms)
      .where(inArray(terms.id, [...new Set(termIds)]));
    return new Map(rows.map((row) => [row.id, row.name]));
  }
}
