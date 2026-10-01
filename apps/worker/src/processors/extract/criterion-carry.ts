import type { ExpressionNode, ReviewStatus } from '@pintell/contracts';
import type { Executor } from '@pintell/db';
import { declarations, requirements } from '@pintell/db/schema';
import { and, eq, notExists, type SQL } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';

import { criterionIdOf } from './criterion-id.js';

/** An operator's decision about a criterion, carried onto its re-read row. */
export interface ReviewDecision {
  readonly reviewStatus: Extract<ReviewStatus, 'approved' | 'rejected'>;
  readonly reviewedByUserId: string | null;
  readonly reviewedAt: Date | null;
  readonly reviewNote: string | null;
}

/** A stored row about to be replaced, as the carry-over reads it. */
export interface ReplacedRow {
  readonly criterionId: string;
  readonly key: string;
  readonly expression: ExpressionNode;
  readonly reviewStatus: ReviewStatus;
  readonly reviewedByUserId: string | null;
  readonly reviewedAt: Date | null;
  readonly reviewNote: string | null;
}

const other = alias(declarations, 'existing_declarations');

/**
 * Moves the answers filed under a legacy criterion id (a row id, from before
 * identities existed) to the identity the same criterion has now. An
 * organization that already answered under the new id keeps that answer.
 */
async function rekeyAnswers(tx: Executor, from: string, to: string): Promise<void> {
  await tx
    .update(declarations)
    .set({ criterionId: to })
    .where(
      and(
        eq(declarations.criterionId, from),
        notExists(
          tx
            .select({ one: other.organizationId })
            .from(other)
            .where(
              and(eq(other.organizationId, declarations.organizationId), eq(other.criterionId, to)),
            ),
        ),
      ),
    );
}

export interface CarryOver {
  /** Answers to move: from a legacy criterion id to the identity the criterion has now. */
  readonly rekeys: readonly (readonly [from: string, to: string])[];
  /** Decided reviews by criterion id, for the re-read row of the same criterion. */
  readonly decisions: ReadonlyMap<string, ReviewDecision>;
}

/**
 * Pure: what must outlive the replaced rows. Answers are keyed by criterion
 * id and survive on their own; rows written before identities existed carry
 * their row id as one, so their answers move to the identity the criterion
 * has now. An operator's approval or rejection is carried by criterion id —
 * a re-read of a rejected criterion must not come back unreviewed. A pending
 * review decides nothing and is not carried.
 */
export function planCarryOver(noticeId: string, rows: readonly ReplacedRow[]): CarryOver {
  const rekeys = new Map<string, string>();
  const decisions = new Map<string, ReviewDecision>();
  for (const row of rows) {
    const current = criterionIdOf(noticeId, row.key, row.expression);
    if (row.criterionId !== current) {
      rekeys.set(row.criterionId, current);
    }
    if (row.reviewStatus === 'approved' || row.reviewStatus === 'rejected') {
      decisions.set(current, {
        reviewStatus: row.reviewStatus,
        reviewedByUserId: row.reviewedByUserId,
        reviewedAt: row.reviewedAt,
        reviewNote: row.reviewNote,
      });
    }
  }
  return { rekeys: [...rekeys], decisions };
}

/** Before a re-read replaces rows: applies `planCarryOver` and returns the decisions to carry. */
export async function carryOverCriteria(
  tx: Executor,
  noticeId: string,
  replaced: SQL,
): Promise<ReadonlyMap<string, ReviewDecision>> {
  const rows: ReplacedRow[] = await tx
    .select({
      criterionId: requirements.criterionId,
      key: requirements.key,
      expression: requirements.expression,
      reviewStatus: requirements.reviewStatus,
      reviewedByUserId: requirements.reviewedByUserId,
      reviewedAt: requirements.reviewedAt,
      reviewNote: requirements.reviewNote,
    })
    .from(requirements)
    .where(replaced);
  const plan = planCarryOver(noticeId, rows);
  for (const [from, to] of plan.rekeys) {
    await rekeyAnswers(tx, from, to);
  }
  return plan.decisions;
}
