import { mergeTenderRules } from '@pintell/ai/extraction';
import type { TenderRulesDraft } from '@pintell/contracts';
import { type Executor, releasePublicSpendHold } from '@pintell/db';
import {
  evaluationCriteria,
  expertPositions,
  extractionRuns,
  noticeSummaries,
  noticeTenderRules,
  requiredDocuments,
  requirementKeys,
  requirements,
} from '@pintell/db/schema';
import { and, type AnyColumn, eq, inArray, isNull, type SQL } from 'drizzle-orm';

import { carryOverCriteria, type ReviewDecision } from './criterion-carry.js';
import type { RunStart } from './extraction-store.js';
import type { RowScope, RunWrite } from './run-write.js';

/** Rows per INSERT: ~16 parameters each stays far below PostgreSQL's 65 535. */
const INSERT_CHUNK = 500;

function chunks<T>(rows: readonly T[]): T[][] {
  const out: T[][] = [];
  for (let start = 0; start < rows.length; start += INSERT_CHUNK) {
    out.push(rows.slice(start, start + INSERT_CHUNK));
  }
  return out;
}

export async function insertRunningRun(db: Executor, start: RunStart): Promise<string> {
  const [row] = await db
    .insert(extractionRuns)
    .values({
      noticeId: start.noticeId,
      documentId: start.documentId,
      ownerOrganizationId: start.ownerOrganizationId,
      layers: [...start.layers],
      purpose: start.purpose ?? 'extraction',
      status: 'running',
      createdAt: start.createdAt,
    })
    .returning({ id: extractionRuns.id });
  if (row === undefined) {
    throw new Error(`No extraction run was created for notice ${start.noticeId}`);
  }
  return row.id;
}

interface ProvenanceColumns {
  readonly noticeId: AnyColumn;
  readonly ownerOrganizationId: AnyColumn;
  readonly layer: AnyColumn;
  readonly sourceDocumentId: AnyColumn;
}

/**
 * The earlier rows a run replaces: a public pass's rows of the layers it
 * completed, or an organization's rows read from the same upload. Never
 * `undefined` — a DELETE without a condition would empty the table.
 */
function replaced(columns: ProvenanceColumns, noticeId: string, scope: RowScope): SQL {
  const condition =
    scope.kind === 'private'
      ? and(
          eq(columns.noticeId, noticeId),
          eq(columns.ownerOrganizationId, scope.ownerOrganizationId),
          eq(columns.sourceDocumentId, scope.documentId),
        )
      : and(
          eq(columns.noticeId, noticeId),
          isNull(columns.ownerOrganizationId),
          inArray(columns.layer, [...scope.replaceLayers]),
        );
  if (condition === undefined) {
    throw new Error('A replacement must name the rows it replaces');
  }
  return condition;
}

/**
 * Deletes the rows the run replaces, first taking what must outlive them: the
 * operators' review decisions (returned by criterion id) and the answers still
 * filed under a legacy id.
 */
async function deleteReplaced(
  tx: Executor,
  write: RunWrite,
): Promise<ReadonlyMap<string, ReviewDecision>> {
  const { scope, noticeId } = write;
  if (scope.kind === 'public' && scope.replaceLayers.length === 0) {
    return new Map();
  }
  const decisions = await carryOverCriteria(tx, noticeId, replaced(requirements, noticeId, scope));
  await tx.delete(requirements).where(replaced(requirements, noticeId, scope));
  await tx.delete(expertPositions).where(replaced(expertPositions, noticeId, scope));
  await tx.delete(evaluationCriteria).where(replaced(evaluationCriteria, noticeId, scope));
  await tx.delete(requiredDocuments).where(replaced(requiredDocuments, noticeId, scope));
  return decisions;
}

async function insertRows(
  tx: Executor,
  runId: string,
  write: RunWrite,
  decisions: ReadonlyMap<string, ReviewDecision>,
): Promise<void> {
  const owner = write.scope.kind === 'private' ? write.scope.ownerOrganizationId : null;
  const provenance = { noticeId: write.noticeId, runId, ownerOrganizationId: owner };
  const { rows } = write;
  if (rows.otherKeys.length > 0) {
    // Registered before any requirement references it (the FK and R9 demand it).
    await tx
      .insert(requirementKeys)
      .values(rows.otherKeys.map((key) => ({ ...key, isCanonical: false })))
      .onConflictDoNothing({ target: requirementKeys.key });
  }
  for (const batch of chunks(rows.requirements)) {
    await tx
      .insert(requirements)
      .values(batch.map((row) => ({ ...row, ...provenance, ...decisions.get(row.criterionId) })));
  }
  for (const batch of chunks(rows.experts)) {
    await tx.insert(expertPositions).values(batch.map((row) => ({ ...row, ...provenance })));
  }
  for (const batch of chunks(rows.criteria)) {
    await tx.insert(evaluationCriteria).values(batch.map((row) => ({ ...row, ...provenance })));
  }
  for (const batch of chunks(rows.requiredDocuments)) {
    await tx.insert(requiredDocuments).values(batch.map((row) => ({ ...row, ...provenance })));
  }
}

/**
 * The rules a pass read, over what earlier passes read (the stored row): a
 * field this pass left silent keeps its earlier answer (a document pass rarely
 * restates the notice's JV rule), one it states the same way stays, and one it
 * states differently — an amendment, or a misreading on either side — becomes
 * unknown and flagged versions_conflict, for the bidder to ask about rather
 * than for the later pass to win silently.
 */
export function rulesOverEarlier(
  rules: TenderRulesDraft,
  earlier: TenderRulesDraft | null,
): TenderRulesDraft {
  return mergeTenderRules([rules, earlier]) ?? rules;
}

async function upsertTenderRules(
  tx: Executor,
  noticeId: string,
  runId: string,
  rules: TenderRulesDraft,
): Promise<void> {
  const [earlier] = await tx
    .select()
    .from(noticeTenderRules)
    .where(eq(noticeTenderRules.noticeId, noticeId))
    .for('update');
  const merged = rulesOverEarlier(rules, earlier ?? null);
  const values = {
    selectionMethod: merged.selectionMethod,
    submissionLanguages: [...merged.submissionLanguages],
    jvAllowed: merged.jvAllowed,
    jvEvaluation: merged.jvEvaluation,
    subconsultantExperienceCounted: merged.subconsultantExperienceCounted,
    oneEoiPerFirm: merged.oneEoiPerFirm,
    keyExpertsEvaluatedAtShortlist: merged.keyExpertsEvaluatedAtShortlist,
    ambiguityFlags: [...merged.ambiguityFlags],
    evidenceQuotes: [...merged.evidenceQuotes],
    runId,
  };
  await tx
    .insert(noticeTenderRules)
    .values({ noticeId, ...values })
    .onConflictDoUpdate({ target: noticeTenderRules.noticeId, set: values });
}

/**
 * The run's end in one transaction: the run row, the rows it replaces, the
 * `other:` keys, the new rows and the summary. A run row without its rows,
 * or rows without their run, would both misreport what happened.
 */
export async function finishRunTransaction(
  db: Executor,
  runId: string,
  write: RunWrite,
  spendHoldId?: string,
): Promise<void> {
  await db.transaction(async (tx) => {
    const { run } = write;
    if (spendHoldId !== undefined) {
      // The cost is booked below; the ceilings must not count it twice.
      await releasePublicSpendHold(tx, spendHoldId);
    }
    await tx
      .update(extractionRuns)
      .set({
        layers: [...run.layers],
        model: run.model,
        promptVersion: run.promptVersion,
        status: run.status,
        inputTokens: run.inputTokens,
        outputTokens: run.outputTokens,
        cacheReadTokens: run.cacheReadTokens,
        cacheWriteTokens: run.cacheWriteTokens,
        costUsd: run.costUsd,
        durationMs: run.durationMs,
        error: run.error,
        stats: run.stats,
        finishedAt: run.finishedAt,
      })
      .where(eq(extractionRuns.id, runId));
    const decisions = await deleteReplaced(tx, write);
    await insertRows(tx, runId, write, decisions);
    if (write.summary !== null) {
      await tx
        .insert(noticeSummaries)
        .values({ noticeId: write.noticeId, runId, ...write.summary })
        .onConflictDoUpdate({
          target: noticeSummaries.noticeId,
          // A new summary is a new text: an earlier review does not vouch for it.
          set: { runId, ...write.summary, reviewedByUserId: null, reviewedAt: null },
        });
    }
    if (write.tenderRules !== null) {
      await upsertTenderRules(tx, write.noticeId, runId, write.tenderRules);
    }
  });
}

export async function markRunFailed(
  db: Executor,
  runId: string,
  error: string,
  now: Date,
  spendHoldId?: string,
): Promise<void> {
  await db
    .update(extractionRuns)
    .set({ status: 'failed', error: error.slice(0, 4000), finishedAt: now })
    .where(eq(extractionRuns.id, runId));
  if (spendHoldId !== undefined) {
    await releasePublicSpendHold(db, spendHoldId);
  }
}
