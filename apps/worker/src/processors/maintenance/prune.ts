import type { IngestScope } from '@pintell/domain/tenders';

/** What the prune decides about one stored notice. */
export interface PruneCandidate {
  readonly id: string;
  readonly country: string | null;
  readonly countries: readonly string[];
}

export type PruneGate =
  | { readonly allowed: true; readonly allows: (countries: readonly string[]) => boolean }
  | { readonly allowed: false; readonly reason: 'focus_ingestion_off' | 'unknown_group' };

/**
 * The safety gate (L-07). Pruning without focus-only ingestion on would be
 * undone by the next sync; an unknown group would resolve to "no country is
 * in scope" and delete the whole mirror. Both refuse.
 */
export function pruneGate(scope: IngestScope): PruneGate {
  if (!scope.restricted) {
    return {
      allowed: false,
      reason: scope.unknownGroup === null ? 'focus_ingestion_off' : 'unknown_group',
    };
  }
  return { allowed: true, allows: scope.allows };
}

/**
 * The notices outside the group, and the countries they are filed under. A
 * notice with no country at all is kept: absent data is not evidence of being
 * out of scope, and the legacy command kept blank-country rows too.
 */
export function outOfScope(
  candidates: readonly PruneCandidate[],
  allows: (countries: readonly string[]) => boolean,
): { readonly ids: string[]; readonly countries: Set<string> } {
  const ids: string[] = [];
  const countries = new Set<string>();
  for (const candidate of candidates) {
    const filed = [
      ...new Set([
        ...candidate.countries,
        ...(candidate.country === null ? [] : [candidate.country]),
      ]),
    ].filter((country) => country.trim() !== '');
    if (filed.length === 0 || allows(filed)) {
      continue;
    }
    ids.push(candidate.id);
    for (const country of filed) {
      countries.add(country);
    }
  }
  return { ids, countries };
}
