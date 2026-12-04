import {
  RADAR_PANEL_STALE_DAYS,
  RADAR_SANCTIONS_STALE_DAYS,
  RADAR_SCOPES,
  type RadarNoticeLevels,
  type RadarResult,
  type RadarScope,
  type RadarSeverity,
  type RadarSources,
  type TenderRadarResponse,
} from '@pintell/contracts';

/** One scope of the radar (this notice, its award, the buyer, the project) as the block lists it. */
export interface RadarGroup {
  scope: RadarScope;
  /** Checks that found something, most serious first. */
  signals: RadarResult[];
  /** Checks that ran on their data and found nothing. */
  clear: RadarResult[];
  /** Checks whose data was missing: never read as clean. */
  notChecked: RadarResult[];
}

export type RadarView =
  | { state: 'pending' }
  | {
      state: 'ready';
      groups: RadarGroup[];
      /** Signals per level, every level present (zero when none). */
      counts: Readonly<Record<RadarSeverity, number>>;
      computedAt: string;
      rulesVersion: number;
      sources: RadarSources;
      /** Sources older today than the radar's own staleness rules allow. */
      stale: { sanctions: boolean; panel: boolean };
      /** The buyer's and project's checks are not computed under the current rules yet: missing, not clean. */
      projectPending: boolean;
      /** A project's radar only: its notices by top level. */
      noticeLevels: RadarNoticeLevels | null;
    };

const RANK: Readonly<Record<RadarSeverity, number>> = { high: 0, medium: 1, low: 2, info: 3 };

/** Whether a timestamp's UTC day is more than `days` calendar days before `today` (`YYYY-MM-DD`). */
function olderThan(at: string | null, days: number, today: string): boolean {
  return at !== null && Date.parse(today) - Date.parse(at.slice(0, 10)) > days * 86_400_000;
}

function bySeverity(left: RadarResult, right: RadarResult): number {
  return RANK[left.severity ?? 'info'] - RANK[right.severity ?? 'info'];
}

/**
 * What the radar block shows. Null when the radar does not cover the notice
 * (another bank): the block is then absent, not drawn empty. A check that
 * does not apply to this notice is left out; one that could not run is
 * listed with its reason, so a missing signal is never mistaken for a clean
 * one. `today` (`YYYY-MM-DD`) dates the sources' staleness.
 */
export function radarView(response: TenderRadarResponse | null, today: string): RadarView | null {
  if (response === null || response.state === 'unsupported') {
    return null;
  }
  if (response.state === 'pending') {
    return { state: 'pending' };
  }
  const groups = RADAR_SCOPES.map((scope): RadarGroup => {
    const own = response.results.filter((result) => result.scope === scope);
    return {
      scope,
      signals: own.filter((result) => result.outcome === 'signal').sort(bySeverity),
      clear: own.filter((result) => result.outcome === 'clear'),
      notChecked: own.filter((result) => result.outcome === 'not_checked'),
    };
  }).filter((group) => group.signals.length + group.clear.length + group.notChecked.length > 0);
  const counts: Record<RadarSeverity, number> = { high: 0, medium: 0, low: 0, info: 0 };
  for (const result of groups.flatMap((group) => group.signals)) {
    if (result.severity !== null) {
      counts[result.severity] += 1;
    }
  }
  return {
    state: 'ready',
    groups,
    counts,
    computedAt: response.computedAt,
    rulesVersion: response.rulesVersion,
    sources: response.sources,
    stale: {
      sanctions: olderThan(response.sources.sanctionsFetchedAt, RADAR_SANCTIONS_STALE_DAYS, today),
      panel: olderThan(response.sources.panelFetchedAt, RADAR_PANEL_STALE_DAYS, today),
    },
    projectPending: response.projectPending === true,
    noticeLevels: response.noticeLevels ?? null,
  };
}

export interface HighlightPart {
  text: string;
  marked: boolean;
}

/**
 * A quote cut into plain and marked runs at every occurrence of each
 * highlight. Highlights are exact substrings of the quote (the API promises
 * it); one that is not found marks nothing, and overlapping ones merge.
 */
export function highlightParts(quote: string, highlights: readonly string[]): HighlightPart[] {
  const marked = new Array<boolean>(quote.length).fill(false);
  for (const highlight of highlights) {
    if (highlight === '') {
      continue;
    }
    let from = quote.indexOf(highlight);
    while (from >= 0) {
      marked.fill(true, from, from + highlight.length);
      from = quote.indexOf(highlight, from + highlight.length);
    }
  }
  const parts: HighlightPart[] = [];
  for (let index = 0; index < quote.length; index += 1) {
    const flag = marked[index] ?? false;
    const last = parts[parts.length - 1];
    if (last?.marked === flag) {
      last.text += quote.charAt(index);
    } else {
      parts.push({ text: quote.charAt(index), marked: flag });
    }
  }
  return parts;
}
