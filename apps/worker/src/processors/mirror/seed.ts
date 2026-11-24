import { type DocumentText, documentStateSchema, type NoticeDetail } from '@ifi/contracts';
import { IfiApiError, IfiUnknownValueError, type Page } from '@ifi/sdk';

import { applyBatch } from './apply-batch.js';
import { documentRef } from './document-plan.js';
import { type FeedChange, seededUpsert, skippedBySdk } from './feed.js';
import { type PullCounters, type PullDeps, withinBudget } from './pull-deps.js';
import { SEED_PHASES, type SeedPhase, type SeedProgress } from './store.js';

/**
 * Re-seeding from the list endpoints (aggregator DESIGN §5.5, write mode): the
 * feed head is taken first, every list is read (from `since`, or whole), and
 * the head becomes the cursor only when the last list is done — so nothing
 * written meanwhile is lost, and what arrives twice is applied idempotently.
 * Each page is applied with its list cursor in one transaction; a pull that
 * runs out of time resumes from there (list cursors live 24 hours; an expired
 * one restarts its list).
 */
export async function beginSeed(deps: PullDeps, since: Date | null): Promise<SeedProgress> {
  const head = await deps.client.changes.head({ signal: deps.signal });
  const seed: SeedProgress = {
    phase: 'notices',
    listCursor: null,
    headCursor: head.cursor,
    headSeq: head.seq,
    since,
    startedAt: deps.now(),
  };
  await deps.store.transaction((tx) => tx.saveSeed(seed));
  deps.log.info(
    { since: since?.toISOString() ?? null, headSeq: head.seq },
    'mirror re-seed started',
  );
  return seed;
}

function nextPhase(phase: SeedPhase): SeedPhase | null {
  return SEED_PHASES[SEED_PHASES.indexOf(phase) + 1] ?? null;
}

/**
 * Detail and text reads a seed page keeps in flight. The aggregator allows a
 * client 600 requests a minute (burst 20); the SDK backs off on a 429.
 */
const SEED_FETCH_CONCURRENCY = 4;

/** `read` over `items`, at most SEED_FETCH_CONCURRENCY at a time, results in input order. */
async function fetchAll<T, R>(items: readonly T[], read: (item: T) => Promise<R>): Promise<R[]> {
  const results: R[] = [];
  let next = 0;
  const lane = async (): Promise<void> => {
    while (next < items.length) {
      const index = next;
      next += 1;
      results[index] = await read(items[index] as T);
    }
  };
  await Promise.all(Array.from({ length: Math.min(SEED_FETCH_CONCURRENCY, items.length) }, lane));
  return results;
}

/** A detail as read, or, when it holds a value this SDK does not know, that row reported as skipped. */
type DetailRead<D> =
  { readonly ok: true; readonly value: D } | { readonly ok: false; readonly skipped: FeedChange };

async function readDetail<D>(read: () => Promise<D>, entity: string): Promise<DetailRead<D>> {
  try {
    return { ok: true, value: await read() };
  } catch (caught) {
    // One row a newer aggregator describes with a value this SDK does not know must
    // not stop the seed: it is reported like an invalid feed state and read again
    // after the SDK is updated (re-seed).
    if (caught instanceof IfiUnknownValueError) {
      return { ok: false, skipped: skippedBySdk(caught.item, entity) };
    }
    throw caught;
  }
}

function isInvalidCursor(error: Error): boolean {
  return (
    error instanceof IfiApiError && error.status === 400 && error.type.endsWith('/invalid-cursor')
  );
}

/** Runs the seed until it is done (true) or the pull's budget is spent (false). */
export async function runSeed(
  deps: PullDeps,
  start: SeedProgress,
  counters: PullCounters,
): Promise<boolean> {
  let seed: SeedProgress | null = start;
  while (seed !== null) {
    if (!withinBudget(deps)) {
      return false;
    }
    let page: { readonly changes: FeedChange[]; readonly nextCursor: string | undefined };
    try {
      page = await readPage(deps, seed);
    } catch (caught) {
      if (caught instanceof Error && isInvalidCursor(caught) && seed.listCursor !== null) {
        deps.log.warn({ phase: seed.phase }, 'seed list cursor expired; reading the list again');
        seed = { ...seed, listCursor: null };
        continue;
      }
      throw caught;
    }
    const phase = nextPhase(seed.phase);
    const next: SeedProgress | null =
      page.nextCursor !== undefined
        ? { ...seed, listCursor: page.nextCursor }
        : phase === null
          ? null
          : { ...seed, phase, listCursor: null };
    const finishing = seed;
    const outcome = await deps.store.transaction(async (tx) => {
      const applied = await applyBatch(tx, page.changes, deps.now());
      await tx.writeDiscrepancies([...applied.kept, ...applied.conflicts], deps.now());
      if (next === null) {
        await tx.saveCursor({
          cursor: finishing.headCursor,
          mode: 'write',
          appliedSeq: finishing.headSeq,
          seededAt: deps.now(),
        });
      }
      await tx.saveSeed(next);
      return applied;
    });
    counters.pages += 1;
    counters.events += page.changes.length;
    counters.applied += outcome.applied;
    counters.kept += outcome.kept.length;
    counters.conflicts += outcome.conflicts.length;
    await deps.afterWrite(outcome);
    seed = next;
  }
  deps.log.info('mirror re-seed finished; following the feed from its head');
  return true;
}

async function readPage(
  deps: PullDeps,
  seed: SeedProgress,
): Promise<{ readonly changes: FeedChange[]; readonly nextCursor: string | undefined }> {
  const { client, signal } = deps;
  const options = {
    cursor: seed.listCursor ?? undefined,
    limit: deps.limits.seedPageLimit,
    signal,
  };
  const since = seed.since ?? undefined;
  const changes: FeedChange[] = [];
  let page: Page<{ readonly id: string }>;
  switch (seed.phase) {
    case 'notices': {
      const notices = await client.notices.page(
        { updatedSince: since, sort: 'updatedAt' },
        options,
      );
      // Each notice's upsert stays just before its documents' states.
      const perNotice = await fetchAll(notices.items, async (item) => {
        const read = await readDetail(() => client.notices.get(item.id, { signal }), 'notice');
        if (!read.ok) {
          return [read.skipped];
        }
        const notice = read.value;
        return [
          seededUpsert({ entity: 'notice', data: notice }, notice.id),
          ...(await documentTexts(deps, notice)),
        ];
      });
      changes.push(...skippedFrom(notices, 'notice'), ...perNotice.flat());
      return { changes, nextCursor: notices.nextCursor };
    }
    case 'projects':
      page = await client.projects.page({ updatedSince: since, sort: 'updatedAt' }, options);
      changes.push(...skippedFrom(page, 'project'));
      for (const read of await fetchAll(page.items, (item) =>
        readDetail(() => client.projects.get(item.id, { signal }), 'project'),
      )) {
        changes.push(
          read.ok
            ? seededUpsert({ entity: 'project', data: read.value }, read.value.id)
            : read.skipped,
        );
      }
      return { changes, nextCursor: page.nextCursor };
    case 'awards':
      page = await client.awards.page({ updatedSince: since, sort: 'updatedAt' }, options);
      changes.push(...skippedFrom(page, 'award'));
      for (const read of await fetchAll(page.items, (item) =>
        readDetail(() => client.awards.get(item.id, { signal }), 'award'),
      )) {
        changes.push(
          read.ok
            ? seededUpsert({ entity: 'award', data: read.value }, read.value.id)
            : read.skipped,
        );
      }
      return { changes, nextCursor: page.nextCursor };
    case 'fx_rates': {
      const rates = await client.reference.fxRates.page(
        since === undefined ? {} : { from: since },
        options,
      );
      changes.push(...skippedFrom(rates, 'fx_rate'));
      for (const rate of rates.items) {
        const id = `${rate.currency}:${rate.date}`;
        changes.push(seededUpsert({ entity: 'fx_rate', data: rate }, id));
      }
      return { changes, nextCursor: rates.nextCursor };
    }
    case 'sanctions': {
      const sanctions = await client.reference.sanctions.page({ updatedSince: since }, options);
      changes.push(...skippedFrom(sanctions, 'sanction'));
      for (const sanction of sanctions.items) {
        changes.push(seededUpsert({ entity: 'sanction', data: sanction }, sanction.id));
      }
      return { changes, nextCursor: sanctions.nextCursor };
    }
  }
}

/** The items a list page left out (values this SDK does not know), reported as skipped. */
function skippedFrom(page: Pick<Page<object>, 'skipped'>, entity: string): FeedChange[] {
  return page.skipped.map((item) => skippedBySdk(item, entity));
}

/**
 * The text of each document a seeded notice lists that Pintell does not hold
 * in that version (lists and notice details carry metadata only), as the
 * document state the feed would have sent.
 */
async function documentTexts(deps: PullDeps, notice: NoticeDetail): Promise<FeedChange[]> {
  const resolved = await deps.store.reads().resolveDocuments(notice.documents.map(documentRef));
  const changes: FeedChange[] = [];
  for (const document of notice.documents) {
    const local = resolved.get(document.id)?.local ?? null;
    const current =
      local !== null &&
      local.sha256 === document.sha256 &&
      local.textChars === document.textChars &&
      local.hasText === document.textChars > 0;
    if (current) {
      continue;
    }
    const text = document.textChars > 0 ? await textOf(deps, document.id) : null;
    const state = documentStateSchema.parse({ ...document, text });
    changes.push(seededUpsert({ entity: 'document', data: state }, document.id));
  }
  return changes;
}

async function textOf(
  deps: PullDeps,
  id: string,
): Promise<Omit<DocumentText, 'documentId'> | null> {
  try {
    const text = await deps.client.documents.text(id, { signal: deps.signal });
    return { text: text.text, truncated: text.truncated, spans: text.spans };
  } catch (caught) {
    if (caught instanceof IfiApiError && caught.status === 404) {
      return null;
    }
    throw caught;
  }
}
