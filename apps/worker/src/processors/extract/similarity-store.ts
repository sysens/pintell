import {
  type ExpressionNode,
  expressionNodeSchema,
  vendorCapabilitySchema,
  type VendorCapability,
} from '@pintell/contracts';
import type { Database } from '@pintell/db';
import { notices, requirements, similarityJudgements, vendorProfiles } from '@pintell/db/schema';
import { Inject, Injectable } from '@nestjs/common';
import { and, countDistinct, eq, gte, inArray, isNull, ne, or } from 'drizzle-orm';

import { DATABASE } from '../../infra/tokens.js';

/** One criterion of a notice, as the similarity check reads it. */
export interface JudgeableCriterion {
  readonly criterionId: string;
  readonly label: string;
  readonly evidenceQuote: string;
  readonly expression: ExpressionNode;
}

export interface JudgementWrite {
  readonly organizationId: string;
  readonly criterionId: string;
  readonly recordFingerprint: string;
  readonly similar: boolean;
  readonly reason: string;
  readonly model: string;
  readonly promptVersion: string;
}

export abstract class SimilarityStore {
  /** The notice's verified criteria the organization may see, one per criterion. */
  abstract criteria(noticeId: string, organizationId: string): Promise<JudgeableCriterion[]>;
  abstract capability(organizationId: string): Promise<VendorCapability | null>;
  /** `YYYY-MM-DD`, or null when the notice is gone or undated. */
  abstract publishedOn(noticeId: string): Promise<string | null>;
  /** `criterionId|fingerprint` pairs already judged for the organization. */
  abstract judged(organizationId: string, criterionIds: readonly string[]): Promise<Set<string>>;
  /** Criteria judged for the organization since `since` (the daily allowance). */
  abstract criteriaJudgedSince(organizationId: string, since: Date): Promise<number>;
  abstract save(rows: readonly JudgementWrite[]): Promise<void>;
}

@Injectable()
export class DrizzleSimilarityStore extends SimilarityStore {
  constructor(@Inject(DATABASE) private readonly db: Database) {
    super();
  }

  async criteria(noticeId: string, organizationId: string): Promise<JudgeableCriterion[]> {
    const rows = await this.db
      .select({
        criterionId: requirements.criterionId,
        label: requirements.label,
        evidenceQuote: requirements.evidenceQuote,
        expression: requirements.expression,
      })
      .from(requirements)
      .where(
        and(
          eq(requirements.noticeId, noticeId),
          eq(requirements.grounding, 'verified'),
          ne(requirements.reviewStatus, 'rejected'),
          or(
            isNull(requirements.ownerOrganizationId),
            eq(requirements.ownerOrganizationId, organizationId),
          ),
        ),
      );
    const seen = new Set<string>();
    return rows.flatMap((row) => {
      // JSONB is typed by the column, not checked by it: validated before use.
      const expression = expressionNodeSchema.safeParse(row.expression);
      if (!expression.success || seen.has(row.criterionId)) {
        return [];
      }
      seen.add(row.criterionId);
      return [{ ...row, expression: expression.data }];
    });
  }

  async capability(organizationId: string): Promise<VendorCapability | null> {
    const [row] = await this.db
      .select({ capability: vendorProfiles.capability })
      .from(vendorProfiles)
      .where(eq(vendorProfiles.organizationId, organizationId))
      .limit(1);
    const parsed = vendorCapabilitySchema.safeParse(row?.capability);
    return parsed.success ? parsed.data : null;
  }

  async publishedOn(noticeId: string): Promise<string | null> {
    const [row] = await this.db
      .select({ noticeDate: notices.noticeDate })
      .from(notices)
      .where(eq(notices.id, noticeId))
      .limit(1);
    return row?.noticeDate ?? null;
  }

  async judged(organizationId: string, criterionIds: readonly string[]): Promise<Set<string>> {
    if (criterionIds.length === 0) {
      return new Set();
    }
    const rows = await this.db
      .select({
        criterionId: similarityJudgements.criterionId,
        fingerprint: similarityJudgements.recordFingerprint,
      })
      .from(similarityJudgements)
      .where(
        and(
          eq(similarityJudgements.organizationId, organizationId),
          inArray(similarityJudgements.criterionId, [...criterionIds]),
        ),
      );
    return new Set(rows.map((row) => `${row.criterionId}|${row.fingerprint}`));
  }

  async criteriaJudgedSince(organizationId: string, since: Date): Promise<number> {
    const [row] = await this.db
      .select({ total: countDistinct(similarityJudgements.criterionId) })
      .from(similarityJudgements)
      .where(
        and(
          eq(similarityJudgements.organizationId, organizationId),
          gte(similarityJudgements.createdAt, since),
        ),
      );
    return row?.total ?? 0;
  }

  async save(rows: readonly JudgementWrite[]): Promise<void> {
    if (rows.length > 0) {
      await this.db
        .insert(similarityJudgements)
        .values([...rows])
        .onConflictDoNothing();
    }
  }
}
