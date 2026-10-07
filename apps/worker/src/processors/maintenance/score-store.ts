import {
  type OrganizationKind,
  tenderCategorySchema,
  vendorCapabilitySchema,
} from '@pintell/contracts';
import { type Database, excluded, latestFxQuotes, requirementSourceKind } from '@pintell/db';
import {
  complianceScores,
  declarations,
  extractionRuns,
  isOpportunityNotice,
  matchScores,
  notices,
  organizations,
  requirements,
  similarityJudgements,
  vendorProfiles,
} from '@pintell/db/schema';
import { datedFxRates, type FxRates } from '@pintell/domain/compliance';
import { Inject, Injectable } from '@nestjs/common';
import { and, arrayOverlaps, eq, gt, gte, inArray, isNull, ne, or, sql } from 'drizzle-orm';

import { DATABASE } from '../../infra/tokens.js';
import type {
  ComplianceScoreRow,
  MatchScoreRow,
  NoticeFacts,
  OrganizationFacts,
  StoredRequirement,
} from './score-notice.js';

export interface ScoredNotice {
  readonly noticeId: string;
  readonly compliance: ComplianceScoreRow | null;
  readonly match: MatchScoreRow;
}

export abstract class ScoreStore {
  abstract organizations(
    only: string | undefined,
    afterId: string | null,
    limit: number,
  ): Promise<{ id: string; kind: OrganizationKind | null }[]>;
  /** The organization's profile and declarations; `invalidProfile` when the stored capability no longer parses. */
  abstract organizationFacts(
    id: string,
    kind: OrganizationKind | null,
  ): Promise<OrganizationFacts & { readonly invalidProfile: boolean }>;
  /** The latest rate per currency, dated, as of `now` (a stale rate is known and not used). */
  abstract fxRates(now: Date): Promise<FxRates>;
  /** Open opportunities in the focus group, plus every notice the organization already has a score for. */
  abstract notices(
    organizationId: string,
    now: Date,
    members: readonly string[] | null,
    afterId: string | null,
    limit: number,
  ): Promise<NoticeFacts[]>;
  /** Verified, unrejected rows, public or the organization's own; `selectRequirements` picks from them. */
  abstract requirements(
    noticeIds: readonly string[],
    organizationId: string,
  ): Promise<StoredRequirement[]>;
  abstract save(organizationId: string, scores: readonly ScoredNotice[]): Promise<void>;
}

@Injectable()
export class DrizzleScoreStore extends ScoreStore {
  constructor(@Inject(DATABASE) private readonly db: Database) {
    super();
  }

  organizations(only: string | undefined, afterId: string | null, limit: number) {
    return this.db
      .select({ id: organizations.id, kind: organizations.kind })
      .from(organizations)
      .where(
        and(
          only === undefined ? eq(organizations.status, 'confirmed') : eq(organizations.id, only),
          isNull(organizations.deletedAt),
          afterId === null ? undefined : gt(organizations.id, afterId),
        ),
      )
      .orderBy(organizations.id)
      .limit(limit);
  }

  async organizationFacts(id: string, kind: OrganizationKind | null) {
    const [profile] = await this.db
      .select()
      .from(vendorProfiles)
      .where(eq(vendorProfiles.organizationId, id));
    const answers = await this.db
      .select({ criterionId: declarations.criterionId, answer: declarations.answer })
      .from(declarations)
      .where(eq(declarations.organizationId, id));
    const capability = vendorCapabilitySchema.safeParse(
      profile?.capability ?? { scalars: {}, collections: {} },
    );
    return {
      kind,
      capability: capability.success ? capability.data : { scalars: {}, collections: {} },
      invalidProfile: !capability.success,
      // Sectors are free text as vendors type it; only real directions can be matched.
      sectors: (profile?.sectors ?? []).flatMap((sector) => {
        const parsed = tenderCategorySchema.safeParse(sector.trim().toLowerCase());
        return parsed.success && parsed.data !== 'unknown' ? [parsed.data] : [];
      }),
      countries: profile?.countries ?? [],
      declarations: new Map(answers.map((row) => [row.criterionId, row.answer])),
    };
  }

  async fxRates(now: Date): Promise<FxRates> {
    return datedFxRates(await latestFxQuotes(this.db), now);
  }

  notices(
    organizationId: string,
    now: Date,
    members: readonly string[] | null,
    afterId: string | null,
    limit: number,
  ) {
    const scored = (table: typeof complianceScores | typeof matchScores) =>
      sql`exists (select 1 from ${table} where ${table.noticeId} = ${notices.id} and ${table.organizationId} = ${organizationId})`;
    return this.db
      .select({
        id: notices.id,
        category: notices.category,
        subcategory: notices.subcategory,
        audience: notices.consultingAudience,
        countries: notices.countries,
        estimatedValue: notices.estimatedValue,
        currency: notices.currency,
        publishedOn: notices.noticeDate,
        source: notices.source,
      })
      .from(notices)
      .where(
        and(
          afterId === null ? undefined : gt(notices.id, afterId),
          or(
            and(
              isOpportunityNotice(),
              gte(notices.deadlineAt, now),
              members === null ? undefined : arrayOverlaps(notices.countries, [...members]),
            ),
            scored(complianceScores),
            scored(matchScores),
          ),
        ),
      )
      .orderBy(notices.id)
      .limit(limit);
  }

  async requirements(
    noticeIds: readonly string[],
    organizationId: string,
  ): Promise<StoredRequirement[]> {
    if (noticeIds.length === 0) {
      return [];
    }
    const rows = await this.db
      .select({
        id: requirements.id,
        noticeId: requirements.noticeId,
        key: requirements.key,
        criterionId: requirements.criterionId,
        label: requirements.label,
        expression: requirements.expression,
        appliesTo: requirements.appliesTo,
        isMandatory: requirements.isMandatory,
        importance: requirements.importance,
        ambiguityFlags: requirements.ambiguityFlags,
        layer: requirements.layer,
        grounding: requirements.grounding,
        reviewStatus: requirements.reviewStatus,
        evidenceQuote: requirements.evidenceQuote,
        sourceKind: requirementSourceKind,
        runCreatedAt:
          sql<Date>`coalesce(${extractionRuns.createdAt}, ${requirements.createdAt})`.mapWith(
            (value: string | Date) => new Date(value),
          ),
      })
      .from(requirements)
      .leftJoin(extractionRuns, eq(extractionRuns.id, requirements.runId))
      .where(
        and(
          inArray(requirements.noticeId, [...noticeIds]),
          eq(requirements.grounding, 'verified'),
          ne(requirements.reviewStatus, 'rejected'),
          or(
            isNull(requirements.ownerOrganizationId),
            eq(requirements.ownerOrganizationId, organizationId),
          ),
        ),
      );
    // The AI similarity check's "yes" answers, as the live assessment reads them.
    const judged = await this.db
      .select({
        criterionId: similarityJudgements.criterionId,
        fingerprint: similarityJudgements.recordFingerprint,
      })
      .from(similarityJudgements)
      .where(
        and(
          eq(similarityJudgements.organizationId, organizationId),
          eq(similarityJudgements.similar, true),
        ),
      );
    const similar = new Map<string, Set<string>>();
    for (const row of judged) {
      similar.set(
        row.criterionId,
        (similar.get(row.criterionId) ?? new Set()).add(row.fingerprint),
      );
    }
    return rows.map((row) => ({ ...row, similarRecords: similar.get(row.criterionId) }));
  }

  async save(organizationId: string, scores: readonly ScoredNotice[]): Promise<void> {
    const assessed = scores.flatMap((row) =>
      row.compliance === null
        ? []
        : [{ ...row.compliance, organizationId, noticeId: row.noticeId }],
    );
    const unassessed = scores.filter((row) => row.compliance === null).map((row) => row.noticeId);
    const c = complianceScores;
    const m = matchScores;
    await this.db.transaction(async (tx) => {
      if (assessed.length > 0) {
        await tx
          .insert(c)
          .values(assessed)
          .onConflictDoUpdate({
            target: [c.organizationId, c.noticeId],
            set: {
              status: excluded(c.status),
              score: excluded(c.score),
              ceiling: excluded(c.ceiling),
              earned: excluded(c.earned),
              openWeight: excluded(c.openWeight),
              lost: excluded(c.lost),
              total: excluded(c.total),
              requirements: excluded(c.requirements),
              satisfied: excluded(c.satisfied),
              blocked: excluded(c.blocked),
              selfDeclared: excluded(c.selfDeclared),
              computedAt: excluded(c.computedAt),
            },
          });
      }
      if (unassessed.length > 0) {
        // A cached score whose requirements are gone (rejected in review) would outlive them.
        await tx
          .delete(c)
          .where(and(eq(c.organizationId, organizationId), inArray(c.noticeId, unassessed)));
      }
      if (scores.length > 0) {
        await tx
          .insert(m)
          .values(scores.map((row) => ({ ...row.match, organizationId, noticeId: row.noticeId })))
          .onConflictDoUpdate({
            target: [m.organizationId, m.noticeId],
            set: {
              score: excluded(m.score),
              hardEligibilityPass: excluded(m.hardEligibilityPass),
              breakdown: excluded(m.breakdown),
              explanation: excluded(m.explanation),
              scorerVersion: excluded(m.scorerVersion),
              computedAt: excluded(m.computedAt),
            },
          });
      }
    });
  }
}
