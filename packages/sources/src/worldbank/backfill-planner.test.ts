import type { PartitionStatus } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

import {
  BACKFILL_LEASE,
  type PartitionSpec,
  type PartitionState,
  RECENT_PARTITION_KEY,
  choosePartition,
  planMissingPartitions,
  subdivisionPartitions,
} from './backfill-planner.js';
import { summariseBackfill } from './backfill-slice.js';

const CIS_PLUS = [
  'Armenia',
  'Azerbaijan',
  'Belarus',
  'Kazakhstan',
  'Kyrgyz Republic',
  'Moldova',
  'Russian Federation',
  'Tajikistan',
  'Uzbekistan',
  'Afghanistan',
];

function plan(options: {
  existing?: string[];
  known?: string[];
  extra?: string[];
  focusOnly?: boolean;
}): PartitionSpec[] {
  return planMissingPartitions({
    existingKeys: new Set(options.existing ?? []),
    knownCountries: options.known ?? [],
    extraCountries: options.extra ?? [],
    focusOnly: options.focusOnly ?? false,
    focusCountries: CIS_PLUS,
  });
}

function state(
  spec: PartitionSpec,
  status: PartitionStatus = 'pending',
  extra: Partial<PartitionState> = {},
): PartitionState {
  return { ...spec, status, nextOffset: 0, upstreamTotal: null, updatedAt: new Date(0), ...extra };
}

describe('planMissingPartitions (discovery mode)', () => {
  it('creates the recent walk and one partition per known country', () => {
    const keys = plan({ known: ['Kenya', 'India', 'India', ''] }).map((spec) => spec.key);
    expect(keys).toEqual([RECENT_PARTITION_KEY, 'country:India', 'country:Kenya']);
  });

  it('sends the country filter upstream', () => {
    const [kenya] = plan({ existing: [RECENT_PARTITION_KEY], known: ['Kenya'] });
    expect(kenya).toEqual({
      key: 'country:Kenya',
      kind: 'country',
      label: 'Kenya',
      filters: { project_ctry_name: 'Kenya' },
    });
  });

  it('is idempotent and picks up countries that appear later', () => {
    const first = plan({ known: ['Kenya'] }).map((spec) => spec.key);
    expect(plan({ existing: first, known: ['Kenya'] })).toEqual([]);
    expect(plan({ existing: first, known: ['Kenya', 'Peru'] }).map((spec) => spec.key)).toEqual([
      'country:Peru',
    ]);
  });

  it('seeds explicitly requested countries', () => {
    expect(plan({ existing: [RECENT_PARTITION_KEY], extra: ['Uzbekistan'] })[0]?.key).toBe(
      'country:Uzbekistan',
    );
  });
});

describe('planMissingPartitions (focus-only mode)', () => {
  it('gives a focus country with nothing stored a partition anyway', () => {
    // No rows -> no partition -> no rows: Belarus and the Russian Federation
    // stayed empty exactly this way while upstream held 1 783 notices.
    const keys = plan({ focusOnly: true }).map((spec) => spec.key);
    expect(keys).toContain('country:Belarus');
    expect(keys).toContain('country:Russian Federation');
    expect(
      plan({ focusOnly: true })
        .map((spec) => spec.label)
        .sort(),
    ).toEqual([...CIS_PLUS].sort());
  });

  it('does not create the unfiltered walk', () => {
    expect(plan({ focusOnly: true }).some((spec) => spec.key === RECENT_PARTITION_KEY)).toBe(false);
  });

  it('is idempotent', () => {
    const first = plan({ focusOnly: true }).map((spec) => spec.key);
    expect(plan({ focusOnly: true, existing: first })).toEqual([]);
  });
});

describe('choosePartition', () => {
  const recent = plan({})[0] ?? { key: '', kind: 'recent', label: '', filters: {} };
  const countries = plan({ focusOnly: true });

  it('works the recent walk first when the mirror is unbounded', () => {
    const chosen = choosePartition([state(countries[0] ?? recent), state(recent)], false);
    expect(chosen?.key).toBe(RECENT_PARTITION_KEY);
  });

  it('never chooses a recent walk left over from before the gate, in any branch', () => {
    // The state the server was actually in: recent half-walked and RUNNING,
    // ten country partitions untouched behind it.
    let partitions = [
      state(recent, 'running', { nextOffset: 30_000, upstreamTotal: 414_197 }),
      ...countries.map((spec) => state(spec)),
    ];
    // Retire whatever is chosen until nothing is left: each pass completes one partition.
    const chosenKeys: string[] = [];
    for (
      let chosen = choosePartition(partitions, true);
      chosen !== null;
      chosen = choosePartition(partitions, true)
    ) {
      const { key } = chosen;
      chosenKeys.push(key);
      partitions = partitions.map((partition) =>
        partition.key === key ? { ...partition, status: 'completed' } : partition,
      );
    }
    expect(chosenKeys).not.toContain(RECENT_PARTITION_KEY);
    expect(chosenKeys).toHaveLength(countries.length);
    // Every country retired: the walk reports done rather than falling back to the global feed.
    expect(partitions.find((partition) => partition.key === RECENT_PARTITION_KEY)?.status).toBe(
      'running',
    );
  });

  it('resumes the recent walk from its checkpoint once the gate comes off', () => {
    const leftOver = state(recent, 'running', { nextOffset: 30_000 });
    expect(choosePartition([leftOver], false)).toMatchObject({ nextOffset: 30_000 });
  });

  it('prefers partitions in progress, then the smallest known total', () => {
    const [a, b, c] = countries.map((spec) => spec);
    if (a === undefined || b === undefined || c === undefined) {
      throw new Error('fixture');
    }
    const inProgress = state(c, 'running', { nextOffset: 200, updatedAt: new Date(5) });
    const small = state(b, 'pending', { upstreamTotal: 50 });
    const unknown = state(a, 'pending');
    expect(choosePartition([unknown, small, inProgress], true)?.key).toBe(c.key);
    expect(choosePartition([unknown, small], true)?.key).toBe(b.key);
    expect(choosePartition([state(a, 'completed')], true)).toBeNull();
  });
});

describe('subdivision, lease and progress', () => {
  it('splits a country past the offset cap by method, never the recent walk', () => {
    const [india] = plan({ existing: [RECENT_PARTITION_KEY], known: ['India'] });
    const children = india === undefined ? [] : subdivisionPartitions(india);
    expect(children.length).toBeGreaterThan(0);
    expect(children[0]).toMatchObject({
      kind: 'country_method',
      filters: { project_ctry_name: 'India', procurement_method_code: 'RFB' },
    });
    expect(
      subdivisionPartitions({ key: 'recent', kind: 'recent', label: '', filters: {} }),
    ).toEqual([]);
  });

  it('keeps the lease short so a killed slice self-heals', () => {
    expect(BACKFILL_LEASE.ttlMs).toBeLessThanOrEqual(300_000);
  });

  it('measures progress in partitions, not rows', () => {
    const progress = summariseBackfill(
      [
        { key: 'recent', status: 'completed', nextOffset: 1000, upstreamTotal: 1000 },
        { key: 'country:Kenya', status: 'running', nextOffset: 500, upstreamTotal: 1000 },
      ],
      100_000,
    );
    expect(progress).toMatchObject({
      partitionsTotal: 2,
      partitionsCompleted: 1,
      rowsWalked: 1500,
      rowsReachableKnown: 2000,
      percent: 50,
      upstreamTotal: 1000,
      complete: false,
    });
  });

  it('is not inflated by partitions whose total is still unknown', () => {
    const progress = summariseBackfill(
      [
        { key: 'recent', status: 'completed', nextOffset: 100, upstreamTotal: 100 },
        { key: 'country:Kenya', status: 'pending', nextOffset: 0, upstreamTotal: null },
        { key: 'country:Peru', status: 'pending', nextOffset: 0, upstreamTotal: null },
        { key: 'country:Chile', status: 'pending', nextOffset: 0, upstreamTotal: null },
      ],
      100_000,
    );
    expect(progress.percent).toBe(25);
    expect(progress.complete).toBe(false);
  });
});
