import type { AwardDetail } from '@ifi/contracts';

import {
  documentDeleteDecision,
  noticeDeleteDecision,
  teamLeadDeleteDecision,
} from './delete-policy.js';
import {
  applyDocument,
  applyNotice,
  type ApplyOutcome,
  conflict,
  emptyOutcome,
} from './apply-documents.js';
import {
  awardColumns,
  fxRateColumns,
  fxRateKey,
  projectColumns,
  sanctionColumns,
  syncRunColumns,
  teamLeadColumns,
} from './entity-columns.js';
import type { FeedChange, FeedEntity, FeedState } from './feed.js';
import type { Discrepancy, MirrorTx } from './store.js';

export type { ApplyOutcome } from './apply-documents.js';

function kept(entity: string, entityId: string, reason: string, seq: string): Discrepancy {
  return { entity, entityId, field: 'delete_kept', local: reason, feed: 'delete', seq };
}

/**
 * Applies one batch of the feed, in `seq` order, inside the caller's
 * transaction (write mode). Idempotent: every write is an upsert to the
 * feed's current state or a delete, so replaying a batch after a crash
 * changes nothing. An award whose notice is not stored yet waits for the end
 * of the batch, where a later change may have brought the notice.
 */
export async function applyBatch(
  tx: MirrorTx,
  changes: readonly FeedChange[],
  now: Date,
): Promise<ApplyOutcome> {
  const outcome = emptyOutcome();
  const waiting: { readonly award: AwardDetail; readonly seq: string }[] = [];
  for (const change of changes) {
    if (change.kind === 'skipped') {
      outcome.conflicts.push({
        entity: change.entity,
        entityId: change.id,
        field: change.reason,
        local: null,
        feed: change.detail,
        seq: change.seq,
      });
    } else if (change.kind === 'delete') {
      await applyDelete(tx, change.entity, change.id, change.seq, now, outcome);
    } else if (change.state.entity === 'award') {
      if (!(await applyAward(tx, change.state.data))) {
        waiting.push({ award: change.state.data, seq: change.seq });
      } else {
        outcome.applied += 1;
        outcome.awards = true;
      }
    } else {
      await applyState(tx, change.state, change.seq, now, outcome);
    }
  }
  for (const { award, seq } of waiting) {
    if (await applyAward(tx, award)) {
      outcome.applied += 1;
      outcome.awards = true;
    } else {
      outcome.conflicts.push(conflict('award', award.id, 'its notice is not stored', seq));
    }
  }
  if (outcome.noticeIds.length > 0 || outcome.projectIds.length > 0) {
    await tx.inheritSectors({ noticeIds: outcome.noticeIds, projectIds: outcome.projectIds });
  }
  return outcome;
}

async function applyAward(tx: MirrorTx, award: AwardDetail): Promise<boolean> {
  if (!(await tx.notices([award.noticeId])).has(award.noticeId)) {
    return false;
  }
  const { row, bidders } = awardColumns(award);
  await tx.upsertAward(row, bidders);
  return true;
}

async function applyState(
  tx: MirrorTx,
  state: Exclude<FeedState, { readonly entity: 'award' }>,
  seq: string,
  now: Date,
  outcome: ApplyOutcome,
): Promise<void> {
  switch (state.entity) {
    case 'notice':
      return applyNotice(tx, state.data, seq, now, outcome);
    case 'document':
      return applyDocument(tx, state.data, seq, now, outcome);
    case 'project': {
      const columns = projectColumns(state.data, now);
      await tx.upsertTeamLeads(columns.teamLeads);
      await tx.upsertProject(columns.row, columns.documents, columns.links);
      outcome.projectIds.push(state.data.id);
      break;
    }
    case 'team_lead':
      await tx.upsertTeamLeads([teamLeadColumns(state.data)]);
      break;
    case 'fx_rate':
      await tx.upsertFxRate(fxRateColumns(state.data));
      outcome.fxRates = true;
      break;
    case 'sanction':
      await tx.upsertSanction(sanctionColumns(state.data));
      outcome.sanctions = true;
      break;
    case 'sync_run':
      await tx.upsertSyncRun(syncRunColumns(state.data));
      break;
    case 'source_logo': {
      // The aggregator serves logo metadata, not bytes: Pintell keeps its own
      // weekly refresh, and a logo that differs is reported, never half-applied.
      const stored = (await tx.sourceLogos()).get(state.data.source) ?? null;
      if (stored !== state.data.sha256) {
        outcome.conflicts.push({
          entity: 'source_logo',
          entityId: state.data.source,
          field: 'sha256',
          local: stored,
          feed: state.data.sha256,
          seq,
        });
      }
      return;
    }
  }
  outcome.applied += 1;
}

async function applyDelete(
  tx: MirrorTx,
  entity: FeedEntity,
  id: string,
  seq: string,
  now: Date,
  outcome: ApplyOutcome,
): Promise<void> {
  switch (entity) {
    case 'notice': {
      const stored = (await tx.notices([id])).get(id) ?? null;
      const references = (await tx.noticeReferences([id])).get(id) ?? [];
      const decision = noticeDeleteDecision(stored, references);
      if (decision.action === 'keep') {
        if (decision.reason !== 'manual') {
          await tx.markNoticeDeleted(id, now);
        }
        outcome.kept.push(kept(entity, id, decision.reason, seq));
        return;
      }
      if (decision.action === 'delete') {
        await tx.deleteNotice(id);
      }
      break;
    }
    case 'document': {
      // Only the recorded mapping (or the same id) identifies what the aggregator deleted.
      const resolved = await tx.resolveDocuments([{ ifiId: id, urlHash: null, sha256: null }]);
      const local = resolved.get(id)?.local ?? null;
      const references =
        local === null ? [] : ((await tx.documentReferences([local.id])).get(local.id) ?? []);
      const decision = documentDeleteDecision(local, references);
      if (decision.action === 'keep') {
        outcome.kept.push(kept(entity, id, decision.reason, seq));
        return;
      }
      if (decision.action === 'delete' && local !== null) {
        await tx.deleteDocument(local.id);
      }
      break;
    }
    case 'team_lead': {
      const decision = teamLeadDeleteDecision((await tx.teamLeads([id])).get(id) ?? null);
      if (decision.action === 'keep') {
        outcome.kept.push(kept(entity, id, decision.reason, seq));
        return;
      }
      if (decision.action === 'delete') {
        await tx.deleteTeamLead(id);
      }
      break;
    }
    case 'project':
      await tx.deleteProject(id);
      break;
    case 'award':
      await tx.deleteAward(id);
      outcome.awards = true;
      break;
    case 'fx_rate': {
      const key = fxRateKey(id);
      if (key === null) {
        outcome.conflicts.push(conflict(entity, id, 'not a <currency>:<date> id', seq));
        return;
      }
      await tx.deleteFxRate(key.currency, key.date);
      outcome.fxRates = true;
      break;
    }
    case 'sanction':
      await tx.deleteSanction(id);
      outcome.sanctions = true;
      break;
    case 'sync_run':
      await tx.deleteSyncRun(id);
      break;
    case 'source_logo':
      // Pintell's logo stays: it holds the bytes the aggregator does not serve.
      return;
  }
  outcome.applied += 1;
}
