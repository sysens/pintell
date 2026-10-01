import type { PartitionKind, PartitionStatus } from '@pintell/contracts';

import type { WorldBankFilters } from './notices-client.js';
import { COUNTRY_FILTER, METHOD_FILTER } from './sync.js';

/**
 * The unfiltered walk over the newest notices of the global feed. It only
 * exists while the mirror is unbounded (see `planMissingPartitions`).
 */
export const RECENT_PARTITION_KEY = 'recent';

/** Method codes used to split a country that outgrows the offset cap. */
export const SUBDIVISION_METHODS = [
  'RFB',
  'RFQ',
  'ICB',
  'NCB',
  'QCBS',
  'CQS',
  'INDV',
  'LCS',
  'DIR',
  'FBS',
  'SSS',
] as const;

/**
 * Only one slice may walk the archive at a time, or two workers re-fetch the
 * same offsets from a public API for no extra data. The worker holds this
 * lease in Redis (`SET key NX PX ttl`) and renews it after every page.
 *
 * A short lease rather than a long lock: a slice killed by a restart or an OOM
 * never runs its release, and a long hold would stall every later slice until
 * it expired. With a lease the walk resumes by itself within `ttlMs`.
 */
export const BACKFILL_LEASE = { key: 'ingest:worldbank:backfill-slice', ttlMs: 120_000 } as const;

/** A partition to create. */
export interface PartitionSpec {
  readonly key: string;
  readonly kind: PartitionKind;
  readonly label: string;
  readonly filters: WorldBankFilters;
}

/** A stored partition, as far as choosing and summarising needs it. */
export interface PartitionState extends PartitionSpec {
  readonly status: PartitionStatus;
  /** The checkpoint: the offset the next slice starts from. */
  readonly nextOffset: number;
  readonly upstreamTotal: number | null;
  readonly updatedAt: Date;
}

export function countryPartitionKey(country: string): string {
  return `country:${country}`;
}

export function countryMethodPartitionKey(country: string, methodCode: string): string {
  return `country:${country}|method:${methodCode}`;
}

export function isPartitionDone(status: PartitionStatus): boolean {
  return status === 'completed' || status === 'subdivided';
}

/** Rows a partition can actually reach, given the offset cap. */
export function reachableTotal(upstreamTotal: number | null, maxOffset: number): number | null {
  return upstreamTotal === null ? null : Math.min(upstreamTotal, maxOffset);
}

export interface PartitionPlanOptions {
  readonly existingKeys: ReadonlySet<string>;
  /** Countries already present in the mirror. */
  readonly knownCountries: Iterable<string>;
  /** Countries an operator asked for explicitly. */
  readonly extraCountries?: Iterable<string>;
  readonly focusOnly: boolean;
  readonly focusCountries: readonly string[];
}

/**
 * The partitions that should exist but do not yet.
 *
 * Countries are discovered from what is already mirrored and re-checked on
 * every call. Discovery alone fails silently once the mirror is bounded to the
 * focus group: a focus country with nothing stored gets no partition, so it is
 * never fetched, so it stays empty — Belarus and the Russian Federation sat at
 * zero that way while upstream held 1 783 notices for them. With focus-only
 * ingestion the focus countries are therefore seeded outright.
 *
 * And `recent` is not created in that mode: its jobs — walking the global
 * newest 100 000 and discovering the country list — belong to the unbounded
 * mirror. Bounded, it stores ~6% of what it fetches, every row of which the
 * country partitions fetch anyway: 1 000 requests for nothing, picked first.
 */
export function planMissingPartitions(options: PartitionPlanOptions): PartitionSpec[] {
  const planned: PartitionSpec[] = [];
  if (!options.focusOnly && !options.existingKeys.has(RECENT_PARTITION_KEY)) {
    planned.push({
      key: RECENT_PARTITION_KEY,
      kind: 'recent',
      label: 'Newest notices (unfiltered)',
      filters: {},
    });
  }
  const countries = new Set<string>();
  const sources = [options.knownCountries, options.extraCountries ?? []];
  if (options.focusOnly) {
    sources.push(options.focusCountries);
  }
  for (const source of sources) {
    for (const name of source) {
      const country = name.trim();
      if (country !== '') {
        countries.add(country);
      }
    }
  }
  for (const country of [...countries].sort()) {
    const key = countryPartitionKey(country);
    if (!options.existingKeys.has(key)) {
      planned.push({
        key,
        kind: 'country',
        label: country,
        filters: { [COUNTRY_FILTER]: country },
      });
    }
  }
  return planned;
}

/**
 * The children of a country partition whose total passed the offset cap: one
 * per procurement method, so rows beyond offset 100 000 stay reachable as the
 * archive grows. `recent` is expected to hit the cap and is never split — the
 * country partitions cover what lies past it.
 */
export function subdivisionPartitions(partition: PartitionSpec): PartitionSpec[] {
  if (partition.kind !== 'country') {
    return [];
  }
  const country = partition.filters[COUNTRY_FILTER] ?? partition.label;
  return SUBDIVISION_METHODS.map((code) => ({
    key: countryMethodPartitionKey(country, code),
    kind: 'country_method',
    label: `${country} · ${code}`,
    filters: { [COUNTRY_FILTER]: country, [METHOD_FILTER]: code },
  }));
}

/**
 * The partition the next slice works on, or null when the archive walk is done.
 *
 * Order: `recent` first (widest coverage fastest, and it seeds the country
 * list); then partitions already in progress, least recently touched first;
 * then untouched ones, smallest known total first so short partitions retire
 * quickly, unknown totals last.
 *
 * Under focus-only ingestion `recent` is skipped in every branch — skipped, not
 * deleted. A `recent` row left from before the gate is RUNNING with a non-zero
 * offset, which is exactly what the in-progress branch picks; excluding it only
 * from the first branch would move the starvation one branch down. Keeping the
 * row keeps its checkpoint, so turning the gate off later costs nothing.
 */
export function choosePartition(
  partitions: readonly PartitionState[],
  focusOnly: boolean,
): PartitionState | null {
  const candidates = partitions.filter(
    (partition) => !(focusOnly && partition.key === RECENT_PARTITION_KEY),
  );
  const open = candidates.filter(
    (partition) => partition.status === 'pending' || partition.status === 'running',
  );
  const recent = open.find((partition) => partition.key === RECENT_PARTITION_KEY);
  if (recent !== undefined) {
    return recent;
  }
  const inProgress = open
    .filter((partition) => partition.status === 'running' && partition.nextOffset > 0)
    .sort((left, right) => left.updatedAt.getTime() - right.updatedAt.getTime());
  if (inProgress[0] !== undefined) {
    return inProgress[0];
  }
  const untouched = [...open].sort(
    (left, right) =>
      compareTotals(left.upstreamTotal, right.upstreamTotal) || compareKeys(left.key, right.key),
  );
  return untouched[0] ?? null;
}

/** Code-point order: deterministic, unlike a locale-aware comparison. */
function compareKeys(left: string, right: string): number {
  if (left === right) {
    return 0;
  }
  return left < right ? -1 : 1;
}

/** Ascending, unknown totals last (PostgreSQL's `ORDER BY upstream_total` default). */
function compareTotals(left: number | null, right: number | null): number {
  if (left === right) {
    return 0;
  }
  if (left === null) {
    return 1;
  }
  if (right === null) {
    return -1;
  }
  return left - right;
}
