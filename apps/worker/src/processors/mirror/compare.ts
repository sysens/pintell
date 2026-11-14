import type {
  AwardDetail,
  DocumentState,
  FxRate,
  NoticeDetail,
  ProjectDetail,
  TeamLead,
} from '@ifi/contracts';
import { normaliseUrl } from '@pintell/documents/fetch';

import type {
  Discrepancy,
  LocalAward,
  LocalDocument,
  LocalLink,
  LocalNotice,
  LocalProject,
  LocalTeamLead,
  ResolvedDocument,
} from './store.js';

// Shadow mode's comparisons (docs/MIRROR.md): what the feed says against what
// Pintell's own ingest stored. Pure; values are shortened for display, and a
// value is compared in one canonical form so formatting never counts.

const MAX_VALUE_CHARS = 300;
type Value = string | number | boolean | null;

export function display(value: Value): string | null {
  return value === null ? null : String(value).slice(0, MAX_VALUE_CHARS);
}

class Differences {
  readonly found: Discrepancy[] = [];

  constructor(
    private readonly entity: string,
    private readonly entityId: string,
    private readonly seq: string | null,
  ) {}

  field(field: string, local: Value, feed: Value): this {
    if (local !== feed) {
      this.found.push({
        entity: this.entity,
        entityId: this.entityId,
        field,
        local: display(local),
        feed: display(feed),
        seq: this.seq,
      });
    }
    return this;
  }

  /** Two sets compared by member; what only one side holds is listed, sorted. */
  set(field: string, local: readonly string[], feed: readonly string[]): this {
    const localSet = new Set(local);
    const feedSet = new Set(feed);
    const onlyLocal = [...localSet].filter((item) => !feedSet.has(item)).sort();
    const onlyFeed = [...feedSet].filter((item) => !localSet.has(item)).sort();
    if (onlyLocal.length > 0 || onlyFeed.length > 0) {
      this.field(field, onlyLocal.join(' | '), onlyFeed.join(' | '));
    }
    return this;
  }
}

function instant(value: Date | string | null): number | null {
  return value === null ? null : new Date(value).getTime();
}

export function missing(entity: string, entityId: string, seq: string | null): Discrepancy {
  return { entity, entityId, field: 'missing_locally', local: null, feed: 'present', seq };
}

export function present(entity: string, entityId: string, seq: string | null): Discrepancy {
  return { entity, entityId, field: 'present_locally', local: 'present', feed: 'deleted', seq };
}

function documentLabel(document: {
  readonly url: string | null;
  readonly sha256: string | null;
  readonly id: string;
}): string {
  const url = document.url === null ? null : normaliseUrl(document.url);
  return url ?? document.sha256 ?? document.id;
}

/**
 * Notices first (the product's core): existence, stage and status, deadline,
 * title, and the set of documents. A document the feed lists is "held" when
 * it resolves to a stored row the notice links; one Pintell links that the
 * feed does not list is "only local".
 */
export function compareNotice(
  feed: NoticeDetail,
  local: LocalNotice | null,
  links: readonly LocalLink[],
  resolved: ReadonlyMap<string, ResolvedDocument>,
  seq: string | null,
): Discrepancy[] {
  if (local === null) {
    return [missing('notice', feed.id, seq)];
  }
  const linked = new Map(
    links.filter((link) => link.removable).map((link) => [link.documentId, link]),
  );
  const feedLabels = feed.documents.map((document) => {
    const match = resolved.get(document.id);
    return match !== undefined && linked.has(match.local.id)
      ? match.local.id
      : documentLabel(document);
  });
  const localLabels = [...linked.values()].map((link) =>
    feedLabels.includes(link.documentId) ? link.documentId : link.label,
  );
  return new Differences('notice', feed.id, seq)
    .field('title', local.title, feed.title)
    .field('kind', local.noticeType, feed.kind)
    .field('status', local.noticeStatus, feed.status)
    .field('publishedAt', local.noticeDate, feed.publishedAt)
    .field('deadlineAt', instant(local.deadlineAt), instant(feed.deadlineAt))
    .field('country', local.country, feed.country)
    .field('opportunityKind', local.opportunityKind, feed.opportunityKind)
    .set('documents', localLabels, feedLabels).found;
}

export function compareDocument(
  feed: DocumentState,
  local: LocalDocument | null,
  seq: string | null,
): Discrepancy[] {
  if (local === null) {
    return [missing('document', feed.id, seq)];
  }
  return new Differences('document', feed.id, seq)
    .field('status', local.status, feed.status)
    .field('kind', local.kind, feed.kind)
    .field('sha256', local.sha256, feed.sha256)
    .field('textChars', local.textChars, feed.textChars).found;
}

export function compareProject(
  feed: ProjectDetail,
  local: LocalProject | null,
  seq: string | null,
): Discrepancy[] {
  if (local === null) {
    return [missing('project', feed.id, seq)];
  }
  return new Differences('project', feed.id, seq)
    .field('name', local.name, feed.name)
    .field('status', local.status, feed.status)
    .field('country', local.country, feed.country)
    .field('closingDate', local.closingDate, feed.closingDate)
    .set(
      'teamLeads',
      local.teamLeadSlugs,
      feed.teamLeads.map((lead) => lead.slug),
    )
    .set(
      'documents',
      local.documentIds,
      feed.documents.map((document) => document.id),
    ).found;
}

function amount(value: string | null): number | null {
  return value === null ? null : Number(value);
}

export function compareAward(
  feed: AwardDetail,
  local: LocalAward | null,
  seq: string | null,
): Discrepancy[] {
  if (local === null) {
    return [missing('award', feed.id, seq)];
  }
  return new Differences('award', feed.id, seq)
    .field('awardDate', local.awardDate, feed.awardDate)
    .field('contractPrice', amount(local.contractPrice), amount(feed.contractPrice))
    .field('supplierNameKey', local.supplierNameKey, feed.supplierNameKey)
    .field('bidders', local.bidders, feed.bidders.length).found;
}

export function compareTeamLead(
  feed: TeamLead,
  local: LocalTeamLead | null,
  seq: string | null,
): Discrepancy[] {
  if (local === null) {
    return [missing('team_lead', feed.slug, seq)];
  }
  return new Differences('team_lead', feed.slug, seq)
    .field('name', local.name, feed.name)
    .field('title', local.title, feed.title).found;
}

export function compareFxRate(
  id: string,
  feed: FxRate,
  local: string | null,
  seq: string | null,
): Discrepancy[] {
  if (local === null) {
    return [missing('fx_rate', id, seq)];
  }
  return new Differences('fx_rate', id, seq).field(
    'unitsPerUsd',
    amount(local),
    amount(feed.unitsPerUsd),
  ).found;
}
