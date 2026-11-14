import { documentRef } from './document-plan.js';
import {
  compareAward,
  compareDocument,
  compareFxRate,
  compareNotice,
  compareProject,
  compareTeamLead,
  missing,
  present,
} from './compare.js';
import type { FeedChange, FeedEntity } from './feed.js';
import type { Discrepancy, EntityKey, MirrorReads } from './store.js';

export interface ComparedBatch {
  /** Every entity compared, so its earlier differences can be dropped when it now agrees. */
  readonly compared: EntityKey[];
  readonly found: Discrepancy[];
}

/**
 * Shadow mode (docs/MIRROR.md): compares a batch with the local rows and
 * writes nothing to them. Reads are batched per entity; a notice's links are
 * read one notice at a time, as the write path does.
 */
export async function compareBatch(
  reads: MirrorReads,
  changes: readonly FeedChange[],
): Promise<ComparedBatch> {
  const compared: EntityKey[] = [];
  const found: Discrepancy[] = [];
  const ids = (entity: FeedEntity): string[] =>
    changes.flatMap((change) =>
      change.kind !== 'skipped' && entityOf(change) === entity ? [change.id] : [],
    );
  const notices = await reads.notices(ids('notice'));
  const projects = await reads.projects(ids('project'));
  const awards = await reads.awards(ids('award'));
  const teamLeads = await reads.teamLeads(ids('team_lead'));
  const fxRates = await reads.fxRates(ids('fx_rate'));
  const logos = await reads.sourceLogos();
  const documentRefs = changes.flatMap((change) => {
    if (change.kind === 'upsert' && change.state.entity === 'document') {
      return [documentRef(change.state.data)];
    }
    if (change.kind === 'upsert' && change.state.entity === 'notice') {
      return change.state.data.documents.map(documentRef);
    }
    if (change.kind === 'delete' && change.entity === 'document') {
      return [{ ifiId: change.id, urlHash: null, sha256: null }];
    }
    return [];
  });
  const documents = await reads.resolveDocuments(documentRefs);
  const sanctionKeys = await reads.sanctionKeys(
    changes.flatMap((change) =>
      change.kind === 'upsert' && change.state.entity === 'sanction'
        ? [`${change.state.data.source}:${change.state.data.nameKey}`]
        : [],
    ),
  );

  for (const change of changes) {
    if (change.kind === 'skipped') {
      continue;
    }
    const entity = entityOf(change);
    const seq = change.seq;
    if (change.kind === 'delete') {
      const held =
        (entity === 'notice' && notices.get(change.id)?.provenance === 'feed') ||
        (entity === 'project' && projects.has(change.id)) ||
        (entity === 'award' && awards.has(change.id)) ||
        (entity === 'team_lead' && teamLeads.has(change.id)) ||
        (entity === 'fx_rate' && fxRates.has(change.id)) ||
        (entity === 'document' && documents.has(change.id));
      compared.push({ entity, entityId: change.id });
      found.push(...(held ? [present(entity, change.id, seq)] : []));
      continue;
    }
    const { state } = change;
    switch (state.entity) {
      case 'notice': {
        const links = notices.has(change.id) ? await reads.noticeLinks(change.id) : [];
        found.push(
          ...compareNotice(state.data, notices.get(change.id) ?? null, links, documents, seq),
        );
        break;
      }
      case 'document':
        found.push(...compareDocument(state.data, documents.get(change.id)?.local ?? null, seq));
        break;
      case 'project':
        found.push(...compareProject(state.data, projects.get(change.id) ?? null, seq));
        break;
      case 'award':
        found.push(...compareAward(state.data, awards.get(change.id) ?? null, seq));
        break;
      case 'team_lead':
        found.push(...compareTeamLead(state.data, teamLeads.get(change.id) ?? null, seq));
        break;
      case 'fx_rate':
        found.push(...compareFxRate(change.id, state.data, fxRates.get(change.id) ?? null, seq));
        break;
      case 'sanction': {
        const key = `${state.data.source}:${state.data.nameKey}`;
        found.push(...(sanctionKeys.has(key) ? [] : [missing('sanction', key, seq)]));
        compared.push({ entity, entityId: key });
        continue;
      }
      case 'source_logo': {
        const stored = logos.get(state.data.source) ?? null;
        if (stored !== state.data.sha256) {
          found.push({
            entity,
            entityId: change.id,
            field: 'sha256',
            local: stored,
            feed: state.data.sha256,
            seq,
          });
        }
        break;
      }
      case 'sync_run':
        // Runs are events of each side, not shared state: nothing to compare.
        continue;
    }
    compared.push({ entity, entityId: change.id });
  }
  return { compared, found };
}

function entityOf(change: Exclude<FeedChange, { readonly kind: 'skipped' }>): FeedEntity {
  return change.kind === 'delete' ? change.entity : change.state.entity;
}
