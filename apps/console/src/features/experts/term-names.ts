import type { ExpertFacet } from '@pintell/contracts';

/**
 * Names of vocabulary values seen in this browser session, per facet. The directory URL
 * holds only term ids, so a selected value is named from a facet response, the operator's
 * own pick, the vocabulary browser that linked here, or — for a value the facet does not
 * list — a lookup by id (`useTermNames`). Plain data outside React: every writer also
 * changes the URL or a query result, which re-renders the readers.
 */
const MAX_ENTRIES = 5000;
const names = new Map<string, string>();

function entryKey(facet: ExpertFacet, value: string): string {
  return `${facet}:${value}`;
}

export interface NamedValue {
  value: string;
  name: string;
}

export function rememberNames(facet: ExpertFacet, items: readonly NamedValue[]): void {
  for (const item of items) {
    const key = entryKey(facet, item.value);
    // Re-inserting moves the entry to the end, so the oldest names are dropped first.
    names.delete(key);
    names.set(key, item.name);
  }
  for (const key of names.keys()) {
    if (names.size <= MAX_ENTRIES) {
      break;
    }
    names.delete(key);
  }
}

export function knownName(facet: ExpertFacet, value: string): string | undefined {
  return names.get(entryKey(facet, value));
}
