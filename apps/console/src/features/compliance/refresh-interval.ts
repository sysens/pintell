import type { ComplianceStatus } from '@pintell/contracts';

/**
 * Cadence of the compliance screen. It is the one screen watched while something
 * happens: a trigger queues a batch and the pending count drains run by run. While that
 * is under way the poll is the progress bar, so it runs fast; at the slow rate a whole
 * batch could finish between two frames.
 */
export const COMPLIANCE_REFRESH = {
  /** A run is in flight, or a trigger was just sent. */
  fast: 3_000,
  /** Nothing running: counts move only when a sync lands. */
  slow: 15_000,
  /** How long a trigger holds the fast rate while its job has not visibly started. */
  afterTrigger: 30_000,
} as const;

export interface ComplianceRefreshInput {
  /** Auto-refresh as the operator left it (pause/resume). */
  enabled: boolean;
  /** The latest status, if any arrived yet. */
  data: Pick<ComplianceStatus, 'recentRuns'> | undefined;
  /** Epoch ms until which a recent trigger keeps the fast rate; 0 when none. */
  fastUntil: number;
  /** The clock to compare `fastUntil` with (epoch ms). */
  now: number;
}

export function hasRunningRun(data: Pick<ComplianceStatus, 'recentRuns'>): boolean {
  return data.recentRuns.some((run) => run.status === 'running');
}

/** The refetch interval for the compliance status, or false while auto-refresh is paused. */
export function complianceRefreshInterval({
  enabled,
  data,
  fastUntil,
  now,
}: ComplianceRefreshInput): number | false {
  if (!enabled) {
    return false;
  }
  const running = data !== undefined && hasRunningRun(data);
  return running || now < fastUntil ? COMPLIANCE_REFRESH.fast : COMPLIANCE_REFRESH.slow;
}
