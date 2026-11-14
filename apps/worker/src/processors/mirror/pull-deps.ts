import type { IfiClient } from '@ifi/sdk';
import type { Logger } from '@pintell/server-kit';

import type { ApplyOutcome } from './apply-batch.js';
import type { MirrorStore } from './store.js';

/** The part of the SDK client the puller uses (the mock server provides all of it in tests). */
export type MirrorClient = Pick<
  IfiClient,
  'changes' | 'notices' | 'projects' | 'awards' | 'documents' | 'reference'
>;

export interface PullLimits {
  readonly mode: 'shadow' | 'write';
  readonly batchLimit: number;
  readonly seedPageLimit: number;
  /** The instant a pull stops reading and hands over to a continuation. */
  readonly deadline: number;
  /** Where a re-seed starts when the request names none (MIRROR_SEED_SINCE). */
  readonly seedSince: Date | null;
}

export interface PullDeps {
  readonly client: MirrorClient;
  readonly store: MirrorStore;
  readonly now: () => Date;
  readonly limits: PullLimits;
  /** Queues what a written batch hands on; runs after its transaction committed. */
  readonly afterWrite: (outcome: ApplyOutcome) => Promise<void>;
  readonly log: Logger;
  readonly signal: AbortSignal;
}

/** Counts of one pull, for the run record, the job result and the console. */
export interface PullCounters {
  events: number;
  applied: number;
  compared: number;
  discrepancies: number;
  kept: number;
  conflicts: number;
  pages: number;
}

export function emptyCounters(): PullCounters {
  return {
    events: 0,
    applied: 0,
    compared: 0,
    discrepancies: 0,
    kept: 0,
    conflicts: 0,
    pages: 0,
  };
}

/** Whether the pull may read one more page. */
export function withinBudget(deps: PullDeps): boolean {
  return !deps.signal.aborted && deps.now().getTime() < deps.limits.deadline;
}
