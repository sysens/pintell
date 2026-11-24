import {
  type AwardDetail,
  awardDetailSchema,
  type DocumentState,
  documentStateSchema,
  type FxRate,
  fxRateSchema,
  type NoticeDetail,
  noticeDetailSchema,
  type ProjectDetail,
  projectDetailSchema,
  type Sanction,
  sanctionSchema,
  type SourceLogo,
  sourceLogoSchema,
  type SyncRun,
  syncRunSchema,
  type TeamLead,
  teamLeadSchema,
} from '@ifi/contracts';
import type { ChangeEvent, SkippedItem } from '@ifi/sdk';
import type { z } from 'zod';

/**
 * The change feed as the mirror applies it (aggregator DESIGN §5.2, §5.5).
 * The SDK checked the envelope; the state each upsert carries is checked here
 * against the aggregator's own contracts, the same schemas its API serializes
 * with, so a field it adds later is dropped rather than refused.
 */
export const FEED_ENTITIES = {
  notice: noticeDetailSchema,
  project: projectDetailSchema,
  team_lead: teamLeadSchema,
  award: awardDetailSchema,
  document: documentStateSchema,
  fx_rate: fxRateSchema,
  sanction: sanctionSchema,
  source_logo: sourceLogoSchema,
  sync_run: syncRunSchema,
} as const;
export type FeedEntity = keyof typeof FEED_ENTITIES;

export type FeedState =
  | { readonly entity: 'notice'; readonly data: NoticeDetail }
  | { readonly entity: 'project'; readonly data: ProjectDetail }
  | { readonly entity: 'team_lead'; readonly data: TeamLead }
  | { readonly entity: 'award'; readonly data: AwardDetail }
  | { readonly entity: 'document'; readonly data: DocumentState }
  | { readonly entity: 'fx_rate'; readonly data: FxRate }
  | { readonly entity: 'sanction'; readonly data: Sanction }
  | { readonly entity: 'source_logo'; readonly data: SourceLogo }
  | { readonly entity: 'sync_run'; readonly data: SyncRun };

/** One change ready to apply or compare; `state` is null for a delete. */
export type FeedChange =
  | {
      readonly kind: 'upsert';
      readonly seq: string;
      readonly id: string;
      readonly state: FeedState;
    }
  | {
      readonly kind: 'delete';
      readonly seq: string;
      readonly id: string;
      readonly entity: FeedEntity;
    }
  /**
   * An entity this build does not know (the API adds entities within /v1, and
   * clients ignore them), or a state that failed its contract: never applied,
   * always reported.
   */
  | {
      readonly kind: 'skipped';
      readonly seq: string;
      readonly id: string;
      readonly entity: string;
      readonly reason: 'unknown_entity' | 'invalid_state';
      readonly detail: string | null;
    };

export function isFeedEntity(entity: string): entity is FeedEntity {
  return Object.hasOwn(FEED_ENTITIES, entity);
}

/** Issue paths only: a value from the feed never reaches a log line. */
function issuePaths(error: z.ZodError): string {
  return error.issues
    .slice(0, 5)
    .map((issue) => `${issue.path.join('.') || '(root)'}: ${issue.code}`)
    .join('; ');
}

function parseState(entity: FeedEntity, data: object): FeedState | z.ZodError {
  // One branch per entity keeps the pairing of name and schema checked by the compiler.
  switch (entity) {
    case 'notice': {
      const parsed = noticeDetailSchema.safeParse(data);
      return parsed.success ? { entity, data: parsed.data } : parsed.error;
    }
    case 'project': {
      const parsed = projectDetailSchema.safeParse(data);
      return parsed.success ? { entity, data: parsed.data } : parsed.error;
    }
    case 'team_lead': {
      const parsed = teamLeadSchema.safeParse(data);
      return parsed.success ? { entity, data: parsed.data } : parsed.error;
    }
    case 'award': {
      const parsed = awardDetailSchema.safeParse(data);
      return parsed.success ? { entity, data: parsed.data } : parsed.error;
    }
    case 'document': {
      const parsed = documentStateSchema.safeParse(data);
      return parsed.success ? { entity, data: parsed.data } : parsed.error;
    }
    case 'fx_rate': {
      const parsed = fxRateSchema.safeParse(data);
      return parsed.success ? { entity, data: parsed.data } : parsed.error;
    }
    case 'sanction': {
      const parsed = sanctionSchema.safeParse(data);
      return parsed.success ? { entity, data: parsed.data } : parsed.error;
    }
    case 'source_logo': {
      const parsed = sourceLogoSchema.safeParse(data);
      return parsed.success ? { entity, data: parsed.data } : parsed.error;
    }
    case 'sync_run': {
      const parsed = syncRunSchema.safeParse(data);
      return parsed.success ? { entity, data: parsed.data } : parsed.error;
    }
  }
}

export function parseChange(event: ChangeEvent): FeedChange {
  const { seq, id, entity } = event;
  if (!isFeedEntity(entity)) {
    return { kind: 'skipped', seq, id, entity, reason: 'unknown_entity', detail: null };
  }
  if (event.op === 'delete') {
    return { kind: 'delete', seq, id, entity };
  }
  const state = parseState(entity, event.data);
  return state instanceof Error
    ? { kind: 'skipped', seq, id, entity, reason: 'invalid_state', detail: issuePaths(state) }
    : { kind: 'upsert', seq, id, state };
}

/**
 * A row the SDK left out before it reached us: a feed event whose state failed
 * its entity's contract, a list item or a detail holding a value this SDK does
 * not know. Never applied, reported like a state that fails here; `entity` is
 * the feed's (or, from a list, the seed phase's) and `seq` is '0' off the feed.
 */
export function skippedBySdk(item: SkippedItem, entity: string): FeedChange {
  return {
    kind: 'skipped',
    seq: item.seq ?? '0',
    id: item.id ?? '',
    entity: item.entity ?? entity,
    reason: 'invalid_state',
    detail: `${item.reason}: ${item.issues.slice(0, 5).join('; ')}`,
  };
}

/** A synthetic upsert, as seeding from the list endpoints produces them (no feed `seq`). */
export function seededUpsert(state: FeedState, id: string): FeedChange {
  return { kind: 'upsert', seq: '0', id, state };
}
