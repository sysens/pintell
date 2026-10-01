import { Injectable } from '@nestjs/common';
import type { CefrLevel, Degree, LanguageProficiency, TermKind } from '@pintell/contracts';
import type { DatabaseHandle, Executor } from '@pintell/db';
import {
  expertCategories,
  expertCertifications,
  expertEducations,
  expertExperiences,
  expertLanguages,
  expertOrganizations,
  experts,
  expertTermLinks,
  expertTypeLinks,
  expertTypes,
  terms,
} from '@pintell/db/schema';
import { and, eq, inArray, isNotNull } from 'drizzle-orm';

import { InjectDatabase } from '../../../infrastructure/database/database.module.js';

export interface TermInfo {
  readonly id: string;
  readonly kind: TermKind;
  readonly roleSlug: string | null;
}

export interface ExpertFields {
  readonly fullName: string;
  readonly identityKey: string;
  readonly photoKey: string | null;
  readonly briefInfo: string | null;
  readonly about: string | null;
  readonly contactInfo: string | null;
  readonly categoryId: string;
  readonly linkedinUrl: string | null;
}

/** Every dated row and link of a profile, ordered as entered (the ordinal is the index). */
export interface ProfileWrite {
  readonly termIds: readonly string[];
  readonly typeSlugs: readonly string[];
  readonly experiences: readonly {
    readonly organizationTermId: string | null;
    readonly jobTermId: string | null;
    readonly regionTermId: string | null;
    readonly startDate: string | null;
    readonly endDate: string | null;
    readonly informationHtml: string | null;
  }[];
  readonly educations: readonly {
    readonly institutionTermId: string | null;
    readonly degree: Degree | null;
    readonly fieldOfStudy: string | null;
    readonly grade: string | null;
    readonly description: string | null;
    readonly startDate: string | null;
    readonly endDate: string | null;
  }[];
  readonly languages: readonly {
    readonly languageTermId: string;
    readonly level: CefrLevel | null;
    readonly proficiency: LanguageProficiency | null;
  }[];
  readonly organizations: readonly {
    readonly organizationTermId: string;
    readonly startDate: string | null;
    readonly endDate: string | null;
  }[];
  readonly certifications: readonly {
    readonly certificateTermId: string;
    readonly issuerTermId: string | null;
    readonly issuedOn: string | null;
    readonly credentialId: string | null;
    readonly purpose: string | null;
  }[];
}

/** Lookups that validate an expert input, and the profile writes themselves. */
@Injectable()
export class ExpertWriterRepository {
  constructor(@InjectDatabase() private readonly database: DatabaseHandle) {}

  transaction<Result>(work: (tx: Executor) => Promise<Result>): Promise<Result> {
    return this.database.db.transaction(work);
  }

  async category(id: string): Promise<{ id: string; isActive: boolean } | null> {
    const [row] = await this.database.db
      .select({ id: expertCategories.id, isActive: expertCategories.isActive })
      .from(expertCategories)
      .where(eq(expertCategories.id, id))
      .limit(1);
    return row ?? null;
  }

  async terms(ids: readonly string[]): Promise<TermInfo[]> {
    if (ids.length === 0) {
      return [];
    }
    return this.database.db
      .select({ id: terms.id, kind: terms.kind, roleSlug: terms.roleSlug })
      .from(terms)
      .where(inArray(terms.id, [...ids]));
  }

  /** Which of `slugs` are roles (second level of the taxonomy), not families. */
  async roleSlugs(slugs: readonly string[]): Promise<Set<string>> {
    if (slugs.length === 0) {
      return new Set();
    }
    const rows = await this.database.db
      .select({ slug: expertTypes.slug })
      .from(expertTypes)
      .where(and(inArray(expertTypes.slug, [...slugs]), isNotNull(expertTypes.parentSlug)));
    return new Set(rows.map((row) => row.slug));
  }

  /** The id is chosen by the caller, so a photo can be copied to its folder before the insert. */
  async insertExpert(
    id: string,
    fields: ExpertFields,
    addedByUserId: string,
    executor: Executor,
  ): Promise<void> {
    await executor.insert(experts).values({ id, ...fields, addedByUserId });
  }

  /** Experts whose row points at the photo key (a legacy row may share a staged one). */
  async photoHolders(photoKey: string): Promise<string[]> {
    const rows = await this.database.db
      .select({ id: experts.id })
      .from(experts)
      .where(eq(experts.photoKey, photoKey));
    return rows.map((row) => row.id);
  }

  async updateExpert(id: string, fields: ExpertFields, executor: Executor): Promise<void> {
    await executor.update(experts).set(fields).where(eq(experts.id, id));
  }

  /** Full replace: every child row and link is deleted and written again. */
  async replaceProfile(expertId: string, profile: ProfileWrite, executor: Executor): Promise<void> {
    await Promise.all([
      executor.delete(expertTermLinks).where(eq(expertTermLinks.expertId, expertId)),
      executor.delete(expertTypeLinks).where(eq(expertTypeLinks.expertId, expertId)),
      executor.delete(expertExperiences).where(eq(expertExperiences.expertId, expertId)),
      executor.delete(expertEducations).where(eq(expertEducations.expertId, expertId)),
      executor.delete(expertLanguages).where(eq(expertLanguages.expertId, expertId)),
      executor.delete(expertOrganizations).where(eq(expertOrganizations.expertId, expertId)),
      executor.delete(expertCertifications).where(eq(expertCertifications.expertId, expertId)),
    ]);
    const ordered = <Row extends object>(rows: readonly Row[]) =>
      rows.map((row, ordinal) => ({ ...row, expertId, ordinal }));
    if (profile.termIds.length > 0) {
      await executor
        .insert(expertTermLinks)
        .values(profile.termIds.map((termId) => ({ expertId, termId })));
    }
    if (profile.typeSlugs.length > 0) {
      await executor
        .insert(expertTypeLinks)
        .values(profile.typeSlugs.map((typeSlug) => ({ expertId, typeSlug })));
    }
    if (profile.experiences.length > 0) {
      await executor.insert(expertExperiences).values(ordered(profile.experiences));
    }
    if (profile.educations.length > 0) {
      await executor.insert(expertEducations).values(ordered(profile.educations));
    }
    if (profile.languages.length > 0) {
      await executor.insert(expertLanguages).values(ordered(profile.languages));
    }
    if (profile.organizations.length > 0) {
      await executor.insert(expertOrganizations).values(ordered(profile.organizations));
    }
    if (profile.certifications.length > 0) {
      await executor.insert(expertCertifications).values(ordered(profile.certifications));
    }
  }

  /** Deletes the expert (profile rows cascade); returns its photo key, or undefined if absent. */
  async deleteExpert(
    id: string,
    executor: Executor,
  ): Promise<{ photoKey: string | null; fullName: string } | undefined> {
    const [row] = await executor
      .delete(experts)
      .where(eq(experts.id, id))
      .returning({ photoKey: experts.photoKey, fullName: experts.fullName });
    return row;
  }
}
