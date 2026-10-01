/**
 * Refresh cadences for screens that watch live state. Polling pauses while the tab is in
 * the background (TanStack Query's default), so an idle console costs the API nothing.
 */
export const REFRESH_INTERVALS = {
  dashboard: 30_000,
  queues: 10_000,
  system: 30_000,
  /** Lists refresh this often while one of their rows is still running. */
  activeRuns: 10_000,
} as const;

export interface PollingOptions {
  refetchInterval: number | false;
  refetchIntervalInBackground: false;
}

/** Query options for a screen that polls every `intervalMs` while `enabled`. */
export function polling(intervalMs: number, enabled = true): PollingOptions {
  return { refetchInterval: enabled ? intervalMs : false, refetchIntervalInBackground: false };
}

/** Poll only while `isActive` holds for the latest data (e.g. a run is still running). */
export function pollWhile<T>(
  isActive: (data: T) => boolean,
  intervalMs: number = REFRESH_INTERVALS.activeRuns,
): (query: { state: { data: T | undefined } }) => number | false {
  return (query) =>
    query.state.data !== undefined && isActive(query.state.data) ? intervalMs : false;
}
