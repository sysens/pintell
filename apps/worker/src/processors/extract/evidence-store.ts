import type { EvidenceProfile } from '@pintell/ai';
import {
  type ErrorCode,
  EXPERT_EVIDENCE_KEYS,
  expertEvidenceItemSchema,
  type StoredExpertEvidence,
} from '@pintell/contracts';
import type { Database } from '@pintell/db';
import {
  expertCertifications,
  expertEducations,
  expertExperiences,
  expertLanguages,
  experts,
  expertSearchEvidence,
  terms,
} from '@pintell/db/schema';
import type { Redis } from '@pintell/server-kit';
import { Inject, Injectable } from '@nestjs/common';
import { and, asc, eq, inArray } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { z } from 'zod';

import { DATABASE, REDIS_CACHE } from '../../infra/tokens.js';

/** A failed check shows as failed for this long, then the position can be asked again quietly. */
const FAILURE_TTL_SECONDS = 10 * 60;

/** The position of a search a check runs for. */
export interface EvidenceRun {
  readonly searchId: string;
  readonly positionId: string;
}

/**
 * What an evidence check reads and leaves: the directory profiles it puts to
 * the model, and the checks themselves (`expert_search_evidence`, one row per
 * search, position and expert), where the API reads them. That a check is
 * under way is a note in Redis (`EXPERT_EVIDENCE_KEYS.run`), which the API
 * sets and this store clears.
 */
export abstract class EvidenceStore {
  /** The profiles of `expertIds` that exist, as the model reads them. */
  abstract profiles(expertIds: readonly string[]): Promise<Map<string, EvidenceProfile>>;
  /** The requirements wording each expert was last checked for, by expert id. */
  abstract checked(searchId: string, positionId: string): Promise<Map<string, string>>;
  abstract save(
    searchId: string,
    positionId: string,
    expertId: string,
    evidence: StoredExpertEvidence,
  ): Promise<void>;
  /**
   * Ends the check: the position stops showing as under way — as failed for a
   * while when `failure` says why nothing could be read.
   */
  abstract finish(run: EvidenceRun, failure: ErrorCode | null): Promise<void>;
}

@Injectable()
export class DrizzleEvidenceStore extends EvidenceStore {
  constructor(
    @Inject(DATABASE) private readonly db: Database,
    @Inject(REDIS_CACHE) private readonly redis: Redis,
  ) {
    super();
  }

  async profiles(expertIds: readonly string[]): Promise<Map<string, EvidenceProfile>> {
    if (expertIds.length === 0) {
      return new Map();
    }
    const ids = [...expertIds];
    const jobs = alias(terms, 'job_terms');
    const companies = alias(terms, 'company_terms');
    const regions = alias(terms, 'region_terms');
    const issuers = alias(terms, 'issuer_terms');
    const [heads, experiences, educations, languages, certificates] = await Promise.all([
      this.db
        .select({ id: experts.id, headline: experts.briefInfo, about: experts.about })
        .from(experts)
        .where(inArray(experts.id, ids)),
      this.db
        .select({
          expertId: expertExperiences.expertId,
          positionTitle: expertExperiences.positionTitle,
          job: jobs.name,
          company: companies.name,
          region: regions.name,
          country: expertExperiences.country,
          startDate: expertExperiences.startDate,
          endDate: expertExperiences.endDate,
          description: expertExperiences.informationHtml,
        })
        .from(expertExperiences)
        .leftJoin(jobs, eq(jobs.id, expertExperiences.jobTermId))
        .leftJoin(companies, eq(companies.id, expertExperiences.organizationTermId))
        .leftJoin(regions, eq(regions.id, expertExperiences.regionTermId))
        .where(inArray(expertExperiences.expertId, ids)),
      this.db
        .select({
          expertId: expertEducations.expertId,
          degree: expertEducations.degree,
          fieldOfStudy: expertEducations.fieldOfStudy,
          institution: terms.name,
          startDate: expertEducations.startDate,
          endDate: expertEducations.endDate,
        })
        .from(expertEducations)
        .leftJoin(terms, eq(terms.id, expertEducations.institutionTermId))
        .where(inArray(expertEducations.expertId, ids))
        .orderBy(asc(expertEducations.ordinal)),
      this.db
        .select({
          expertId: expertLanguages.expertId,
          name: terms.name,
          proficiency: expertLanguages.proficiency,
        })
        .from(expertLanguages)
        .innerJoin(terms, eq(terms.id, expertLanguages.languageTermId))
        .where(inArray(expertLanguages.expertId, ids))
        .orderBy(asc(expertLanguages.ordinal)),
      this.db
        .select({
          expertId: expertCertifications.expertId,
          name: terms.name,
          issuer: issuers.name,
        })
        .from(expertCertifications)
        .innerJoin(terms, eq(terms.id, expertCertifications.certificateTermId))
        .leftJoin(issuers, eq(issuers.id, expertCertifications.issuerTermId))
        .where(inArray(expertCertifications.expertId, ids)),
    ]);
    const of = <Row extends { expertId: string }>(rows: readonly Row[], id: string): Row[] =>
      rows.filter((row) => row.expertId === id);
    return new Map(
      heads.map((head) => [
        head.id,
        {
          headline: head.headline,
          about: head.about,
          experiences: of(experiences, head.id).map((row) => ({
            title: row.positionTitle ?? row.job,
            company: row.company,
            region: row.region ?? row.country,
            startDate: row.startDate,
            endDate: row.endDate,
            description: row.description,
          })),
          educations: of(educations, head.id),
          languages: of(languages, head.id),
          certificates: of(certificates, head.id),
        },
      ]),
    );
  }

  async checked(searchId: string, positionId: string): Promise<Map<string, string>> {
    const rows = await this.db
      .select({
        expertId: expertSearchEvidence.expertId,
        requirementsKey: expertSearchEvidence.requirementsKey,
      })
      .from(expertSearchEvidence)
      .where(
        and(
          eq(expertSearchEvidence.searchId, searchId),
          eq(expertSearchEvidence.positionId, positionId),
        ),
      );
    return new Map(rows.map((row) => [row.expertId, row.requirementsKey]));
  }

  async save(
    searchId: string,
    positionId: string,
    expertId: string,
    evidence: StoredExpertEvidence,
  ): Promise<void> {
    const check = {
      requirementsKey: evidence.requirementsKey,
      items: z.array(expertEvidenceItemSchema).parse(evidence.items),
      model: evidence.model,
      promptVersion: evidence.promptVersion,
      checkedAt: new Date(evidence.checkedAt),
    };
    // A later check of the same expert (another wording of the requirements) replaces the row.
    await this.db
      .insert(expertSearchEvidence)
      .values({ searchId, positionId, expertId, ...check })
      .onConflictDoUpdate({
        target: [
          expertSearchEvidence.searchId,
          expertSearchEvidence.positionId,
          expertSearchEvidence.expertId,
        ],
        set: check,
      });
  }

  async finish(run: EvidenceRun, failure: ErrorCode | null): Promise<void> {
    const key = EXPERT_EVIDENCE_KEYS.run(run.searchId, run.positionId);
    if (failure === null) {
      await this.redis.del(key);
    } else {
      await this.redis.set(key, `failed:${failure}`, 'EX', FAILURE_TTL_SECONDS);
    }
  }
}
