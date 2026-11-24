import type {
  BackfillActionInput,
  ClassifyActionInput,
  EnrichActionInput,
  HarvestActionInput,
  NeighboursActionInput,
  ReindexActionInput,
  SyncActionInput,
} from '@pintell/api-client';
import {
  backfillActionBodySchema,
  classifyActionBodySchema,
  type ClassifyScope,
  enrichActionBodySchema,
  type EnrichStep,
  harvestActionBodySchema,
  type HarvestMode,
  type IngestedSource,
  neighboursActionBodySchema,
  reindexActionBodySchema,
  type ReindexKind,
  syncActionBodySchema,
} from '@pintell/contracts';

/** A request ready to send, or the first field the contract refused. */
export type BodyResult<Body> = { ok: true; body: Body } | { ok: false; field: string | null };

interface ParseOutcome<Body> {
  readonly success: boolean;
  readonly data?: Body;
  readonly error?: { readonly issues: readonly { readonly path: readonly PropertyKey[] }[] };
}

function outcome<Body>(parsed: ParseOutcome<Body>): BodyResult<Body> {
  if (parsed.success && parsed.data !== undefined) {
    return { ok: true, body: parsed.data };
  }
  const field = parsed.error?.issues[0]?.path[0];
  return { ok: false, field: typeof field === 'string' ? field : null };
}

/** Empty means "the job's default"; anything else must be a whole number (else NaN, refused). */
export function optionalCount(text: string): number | undefined {
  const trimmed = text.trim();
  if (trimmed === '') {
    return undefined;
  }
  return /^\d+$/.test(trimmed) ? Number(trimmed) : Number.NaN;
}

function optionalText(text: string): string | undefined {
  const trimmed = text.trim();
  return trimmed === '' ? undefined : trimmed;
}

/** ADB's job reads at most this many listing pages (`@pintell/jobs` syncAdbPayload). */
export const ADB_MAX_PAGES = 50;

export interface SyncForm {
  readonly source: IngestedSource;
  readonly pages: string;
  readonly country: string;
  readonly methodCode: string;
  readonly rows: string;
  readonly refreshProfiles: boolean;
}

/**
 * A manual sync (legacy `TriggerSyncSerializer`): country, method code and
 * rows narrow a World Bank run; a profile refresh re-reads ADB/EBRD pages;
 * EBRD and AIIB listings are read whole, so they take no page cap.
 */
export function syncBody(form: SyncForm): BodyResult<SyncActionInput> {
  const worldBank = form.source === 'worldbank';
  const fullListing = form.source === 'ebrd' || form.source === 'aiib';
  const pages = fullListing ? undefined : optionalCount(form.pages);
  if (form.source === 'adb' && pages !== undefined && pages > ADB_MAX_PAGES) {
    return { ok: false, field: 'pages' };
  }
  return outcome(
    syncActionBodySchema.safeParse({
      source: form.source,
      ...(fullListing ? {} : { pages }),
      ...(worldBank
        ? {
            country: optionalText(form.country),
            methodCode: optionalText(form.methodCode),
            rows: optionalCount(form.rows),
          }
        : {}),
      refreshProfiles: !worldBank && form.source !== 'aiib' && form.refreshProfiles,
    }),
  );
}

export function backfillBody(form: {
  readonly partitionKey: string;
  readonly pages: string;
  readonly rows: string;
}): BodyResult<BackfillActionInput> {
  return outcome(
    backfillActionBodySchema.safeParse({
      partitionKey: optionalText(form.partitionKey),
      pages: optionalCount(form.pages),
      rows: optionalCount(form.rows),
    }),
  );
}

export function enrichBody(
  steps: readonly EnrichStep[],
  limit: string,
): BodyResult<EnrichActionInput> {
  return outcome(
    enrichActionBodySchema.safeParse({ steps: [...steps], limit: optionalCount(limit) }),
  );
}

export function harvestBody(form: {
  readonly mode: HarvestMode;
  readonly discoverLimit: string;
  readonly fetchLimit: string;
}): BodyResult<HarvestActionInput> {
  return outcome(
    harvestActionBodySchema.safeParse({
      mode: form.mode,
      discoverLimit: form.mode === 'fetch' ? undefined : optionalCount(form.discoverLimit),
      fetchLimit: form.mode === 'discover' ? undefined : optionalCount(form.fetchLimit),
    }),
  );
}

/** Notice ids typed or pasted one per line (commas and spaces also separate them). */
export function noticeIdList(text: string): string[] {
  return [...new Set(text.split(/[\s,;]+/u).filter((id) => id !== ''))];
}

export function classifyBody(form: {
  readonly scope: ClassifyScope;
  readonly limit: string;
  readonly continueUntilDone: boolean;
  readonly rulesOnly: boolean;
  readonly noticeIds: string;
}): BodyResult<ClassifyActionInput> {
  const selected = form.scope === 'selected';
  const ids = noticeIdList(form.noticeIds);
  return outcome(
    classifyActionBodySchema.safeParse({
      scope: form.scope,
      limit: selected ? undefined : optionalCount(form.limit),
      continueUntilDone: !selected && form.continueUntilDone,
      rulesOnly: form.scope === 'reclassify' || form.rulesOnly,
      noticeIds: selected ? ids : undefined,
    }),
  );
}

export function reindexBody(form: {
  readonly kind: ReindexKind;
  readonly focus: boolean;
  readonly limit: string;
  readonly dryRun: boolean;
  readonly continueUntilDone: boolean;
}): BodyResult<ReindexActionInput> {
  return outcome(
    reindexActionBodySchema.safeParse({
      kind: form.kind,
      focus: form.focus,
      limit: optionalCount(form.limit),
      dryRun: form.dryRun,
      continueUntilDone: !form.dryRun && form.continueUntilDone,
    }),
  );
}

export function neighboursBody(form: {
  readonly everywhere: boolean;
  readonly recompute: boolean;
  readonly limit: string;
  readonly continueUntilDone: boolean;
}): BodyResult<NeighboursActionInput> {
  return outcome(
    neighboursActionBodySchema.safeParse({
      everywhere: form.everywhere,
      recompute: form.recompute,
      limit: optionalCount(form.limit),
      continueUntilDone: form.continueUntilDone,
    }),
  );
}
