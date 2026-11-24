import { type ChangeBatch, IfiApiError } from '@ifi/sdk';

import { applyBatch } from './apply-batch.js';
import { type FeedChange, parseChange, skippedBySdk } from './feed.js';
import { emptyCounters, type PullCounters, type PullDeps, withinBudget } from './pull-deps.js';
import { beginSeed, runSeed } from './seed.js';
import { compareBatch } from './shadow.js';
import type { Discrepancy, FeedPosition, MirrorState } from './store.js';

export interface PullRequest {
  /** Re-read the lists first (write mode), or retake the head (shadow mode). */
  readonly reseed: boolean;
  readonly since: Date | null;
}

export interface PullReport extends PullCounters {
  /** `caught_up`: the feed was read to its end; `partial`: the budget ran out first. */
  readonly status: 'caught_up' | 'partial';
  readonly appliedSeq: string | null;
  readonly seeding: string | null;
  /** The feed answered 410: events after the cursor were pruned (aggregator DESIGN §5.2). */
  readonly gone: boolean;
}

/**
 * How far before the last moment the mirror was in sync a re-seed after a 410
 * starts: list endpoints filter on the rows' own `updatedAt`, which a writer
 * stamps before its transaction commits.
 */
const RESEED_OVERLAP_MS = 60 * 60_000;

/**
 * One pull (docs/MIRROR.md): position the cursor (seeding first when write
 * mode has none of its own), then read the feed page by page until it is
 * caught up or the budget is spent. Write mode applies each page and stores
 * its cursor in one transaction; shadow mode compares and then stores it.
 */
export async function pull(deps: PullDeps, request: PullRequest): Promise<PullReport> {
  const counters = emptyCounters();
  const { mode } = deps.limits;
  let state = await deps.store.state();
  let gone = false;

  if (
    mode === 'shadow' &&
    (request.reseed || state.cursor === null || state.cursorMode !== 'shadow')
  ) {
    await takeHead(deps, state);
    state = await deps.store.state();
  }
  if (mode === 'write') {
    if (
      state.seed === null &&
      (request.reseed || state.cursor === null || state.cursorMode !== 'write')
    ) {
      await beginSeed(deps, request.since ?? deps.limits.seedSince);
      state = await deps.store.state();
    }
    if (state.seed !== null) {
      if (!(await runSeed(deps, state.seed, counters))) {
        return report(counters, 'partial', state, false);
      }
      state = await deps.store.state();
    }
  }

  let cursor = state.cursor ?? undefined;
  let appliedSeq = state.appliedSeq;
  while (withinBudget(deps)) {
    let batch: ChangeBatch;
    try {
      batch = await deps.client.changes.page({
        cursor,
        limit: deps.limits.batchLimit,
        signal: deps.signal,
      });
    } catch (caught) {
      if (caught instanceof IfiApiError && caught.isCursorExpired) {
        gone = true;
        await recoverFromGone(deps, await deps.store.state());
        return report(counters, 'partial', await deps.store.state(), gone);
      }
      throw caught;
    }
    // What the SDK left out is recorded beside what fails here, never applied.
    const changes = [
      ...batch.changes.map(parseChange),
      ...batch.skipped.map((item) => skippedBySdk(item, 'unknown')),
    ];
    appliedSeq = lastSeq([...batch.changes, ...batch.skipped]) ?? appliedSeq;
    const position: FeedPosition = {
      cursor: batch.cursor,
      mode,
      appliedSeq,
      ...(batch.hasMore ? {} : { caughtUpAt: deps.now() }),
    };
    counters.pages += 1;
    counters.events += changes.length;
    await (mode === 'write'
      ? applyPage(deps, changes, position, counters)
      : comparePage(deps, changes, position, counters));
    cursor = batch.cursor;
    if (!batch.hasMore) {
      return report(counters, 'caught_up', await deps.store.state(), gone);
    }
  }
  return report(counters, 'partial', await deps.store.state(), gone);
}

/** The highest feed `seq` among applied and skipped events: the batch ends there either way. */
function lastSeq(events: readonly { readonly seq?: string | undefined }[]): string | undefined {
  let last: bigint | undefined;
  for (const { seq } of events) {
    if (seq !== undefined && (last === undefined || BigInt(seq) > last)) {
      last = BigInt(seq);
    }
  }
  return last?.toString();
}

async function applyPage(
  deps: PullDeps,
  changes: readonly FeedChange[],
  position: FeedPosition,
  counters: PullCounters,
): Promise<void> {
  // What was kept or not applied commits with the cursor, never after it. The
  // follow-ups are queued after the commit; one lost to a crash there is picked
  // up by the `extract-pending` and `index-pending` sweeps, as after a sync.
  const outcome = await deps.store.transaction(async (tx) => {
    const applied = await applyBatch(tx, changes, deps.now());
    await tx.writeDiscrepancies([...applied.kept, ...applied.conflicts], deps.now());
    await tx.saveCursor(position);
    return applied;
  });
  counters.applied += outcome.applied;
  counters.kept += outcome.kept.length;
  counters.conflicts += outcome.conflicts.length;
  await deps.afterWrite(outcome);
}

async function comparePage(
  deps: PullDeps,
  changes: readonly FeedChange[],
  position: FeedPosition,
  counters: PullCounters,
): Promise<void> {
  const { compared, found } = await compareBatch(deps.store.reads(), changes);
  const skipped: Discrepancy[] = changes.flatMap((change) =>
    change.kind === 'skipped'
      ? [
          {
            entity: change.entity,
            entityId: change.id,
            field: change.reason,
            local: null,
            feed: change.detail,
            seq: change.seq,
          },
        ]
      : [],
  );
  await deps.store.recordDiscrepancies([...found, ...skipped], compared, deps.now());
  await deps.store.saveCursor(position);
  counters.compared += compared.length;
  counters.discrepancies += found.length + skipped.length;
}

/** Shadow mode starts (or restarts) at the head: it compares what changes from now on. */
async function takeHead(deps: PullDeps, state: MirrorState): Promise<void> {
  const head = await deps.client.changes.head({ signal: deps.signal });
  await deps.store.saveCursor({
    cursor: head.cursor,
    mode: 'shadow',
    appliedSeq: head.seq,
    seededAt: deps.now(),
  });
  deps.log.info(
    { previousSeq: state.appliedSeq, headSeq: head.seq },
    'mirror shadow cursor at the feed head',
  );
}

/**
 * A 410: the events after the cursor were pruned. Shadow mode notes the gap
 * and starts again at the head; write mode re-seeds from the lists with
 * `updatedSince` = the last time it was in sync (less an overlap), then
 * follows the feed from the head it took first.
 */
async function recoverFromGone(deps: PullDeps, state: MirrorState): Promise<void> {
  deps.log.warn(
    { appliedSeq: state.appliedSeq, caughtUpAt: state.caughtUpAt },
    'mirror cursor expired (410)',
  );
  const shadow = deps.limits.mode === 'shadow';
  if (shadow) {
    await takeHead(deps, state);
  } else {
    const since =
      state.caughtUpAt === null ? null : new Date(state.caughtUpAt.getTime() - RESEED_OVERLAP_MS);
    await beginSeed(deps, since);
  }
  // Both modes say so: the lists a re-seed reads hold only rows that still
  // exist, so a delete inside the gap is never replayed and an operator must
  // know the local copy may hold rows the aggregator removed.
  await deps.store.recordDiscrepancies(
    [
      {
        entity: 'feed',
        entityId: 'cursor',
        field: 'gap',
        local: state.appliedSeq,
        feed: shadow ? 'expired' : 'expired: re-seeded, deletes in the gap not replayed',
        seq: null,
      },
    ],
    [],
    deps.now(),
  );
}

function report(
  counters: PullCounters,
  status: 'caught_up' | 'partial',
  state: MirrorState,
  gone: boolean,
): PullReport {
  return {
    ...counters,
    status,
    appliedSeq: state.appliedSeq,
    seeding: state.seed?.phase ?? null,
    gone,
  };
}
