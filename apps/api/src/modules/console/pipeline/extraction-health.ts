import type { ExtractionQuality, ExtractionSpending } from '@pintell/contracts';
import type { ExtractionSpend } from '@pintell/db';

import type {
  ExtractionHealthRepository,
  PromptVersionCount,
  QualityWindow,
} from './extraction-health.repository.js';

/** A week: long enough to hold a few sweeps, short enough to show today's regression. */
export const QUALITY_WINDOW_DAYS = 7;
const DAY_MS = 86_400_000;

export type ExtractionHealthStore = Pick<
  ExtractionHealthRepository,
  'quality' | 'promptVersions' | 'outdatedRequirements' | 'spend'
>;

export interface SpendCeilings {
  readonly dailyUsd: number;
  readonly monthlyUsd: number;
}

function rate(part: number, whole: number): number | null {
  return whole === 0 ? null : Math.round((part / whole) * 10_000) / 10_000;
}

function money(value: number): number {
  return Math.round(value * 1_000_000) / 1_000_000;
}

/** The window's counts as the console shows them; an empty window has no rates, not zero ones. */
export function toQuality(
  window: QualityWindow,
  versions: readonly PromptVersionCount[],
  outdatedRequirements: number,
  currentPromptVersion: string,
): ExtractionQuality {
  const checked = window.verified + window.notFound + window.valueMismatch;
  return {
    windowDays: QUALITY_WINDOW_DAYS,
    runs: window.runs,
    failed: window.failed,
    degraded: window.degraded,
    failureRate: rate(window.failed + window.degraded, window.runs),
    groundingRate: rate(window.verified, checked),
    notFound: window.notFound,
    valueMismatch: window.valueMismatch,
    evaluableShare: rate(window.evaluable, window.evaluableOf),
    currentPromptVersion,
    promptVersions: versions.map((entry) => ({ version: entry.version, runs: entry.runs })),
    outdatedRequirements,
  };
}

/** The ceilings, what was spent against them, and which one — if any — holds extraction to L1. */
export function toSpending(spend: ExtractionSpend, caps: SpendCeilings): ExtractionSpending {
  let capped: ExtractionSpending['capped'] = null;
  if (spend.monthUsd >= caps.monthlyUsd) {
    capped = 'monthly';
  } else if (spend.todayUsd >= caps.dailyUsd) {
    capped = 'daily';
  }
  return {
    dailyCapUsd: caps.dailyUsd,
    monthlyCapUsd: caps.monthlyUsd,
    spentTodayUsd: money(spend.todayUsd),
    spentMonthUsd: money(spend.monthUsd),
    capped,
  };
}

/** Both health blocks of the compliance status, read together. */
export async function extractionHealth(
  store: ExtractionHealthStore,
  now: Date,
  caps: SpendCeilings,
  currentPromptVersion: string,
): Promise<{ quality: ExtractionQuality; spending: ExtractionSpending }> {
  const since = new Date(now.getTime() - QUALITY_WINDOW_DAYS * DAY_MS);
  const [window, versions, outdated, spend] = await Promise.all([
    store.quality(since),
    store.promptVersions(since),
    store.outdatedRequirements(currentPromptVersion),
    store.spend(now),
  ]);
  return {
    quality: toQuality(window, versions, outdated, currentPromptVersion),
    spending: toSpending(spend, caps),
  };
}
