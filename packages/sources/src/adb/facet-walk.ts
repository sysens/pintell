import { UpstreamParseError } from '../errors.js';
import { type Facet, parseFacet } from './facet.js';
import { nextPageEvent, parseListingRows, resultsTotal } from './listing-parser.js';
import type { AdbPageState, CmsSession } from './session.js';

/**
 * `csrnId → [label, …]` as one of the listing's own filters files them — the
 * countries a reader searches by, or ADB's sectors.
 *
 * Each option is ticked alone — the page a search returns renders its box
 * ticked, and replaying that carried every earlier option into every later
 * search (counts grew 3, 77, 81 … 212). All or nothing: an option whose walk
 * does not reach the total its own results state ("51 - 75 of 76") fails the
 * whole map, because a partial map would file notices under whichever
 * options happened to be read. About one request per option plus one per
 * extra results page.
 */
export async function facetAssignments(
  session: CmsSession,
  homeUrl: string,
  facet: Facet,
  maxPages: number,
  signal: AbortSignal | undefined,
): Promise<Map<string, string[]>> {
  const home = await session.get(homeUrl, signal);
  let state = await session.post(home, { event: 'show', source: facet.region }, [], signal);
  const labels = parseFacet(state.document, facet).map((option) => option.label);
  if (labels.length === 0) {
    throw new UpstreamParseError('adb', facet.name, 'the filter carries no options', state.url);
  }
  const assignments = new Map<string, string[]>();
  for (const label of labels) {
    // Tokens are signed per state, so the option is re-read off the page the
    // previous search returned instead of being reused.
    const options = parseFacet(state.document, facet);
    const option = options.find((candidate) => candidate.label === label);
    if (option === undefined) {
      throw new UpstreamParseError('adb', facet.name, `lost ${label} mid-walk`, state.url);
    }
    const others = options
      .map((candidate) => candidate.checkbox)
      .filter((box) => box !== option.checkbox);
    const ticked = { [option.checkbox]: 'on' };
    const first = await session.post(state, { ...option.event, ...ticked }, others, signal);
    const { found, last } = await readAllResults(session, first, facet, label, {
      ticked,
      others,
      maxPages,
      signal,
    });
    for (const csrnId of found) {
      assignments.set(csrnId, [...(assignments.get(csrnId) ?? []), label]);
    }
    state = last;
  }
  return assignments;
}

/** Every CSRN id one filtered search returns, across its result pages. */
async function readAllResults(
  session: CmsSession,
  first: AdbPageState,
  facet: Facet,
  label: string,
  paging: {
    readonly ticked: Readonly<Record<string, string>>;
    readonly others: readonly string[];
    readonly maxPages: number;
    readonly signal: AbortSignal | undefined;
  },
): Promise<{ found: Set<string>; last: AdbPageState }> {
  const found = new Set<string>();
  let result = first;
  let total: number | null = null;
  for (let page = 1; ; page += 1) {
    for (const row of parseListingRows(result.document).rows) {
      found.add(row.csrnId);
    }
    total = resultsTotal(result.document) ?? total;
    const next = nextPageEvent(result.document);
    if (next === null) {
      break;
    }
    if (page >= paging.maxPages) {
      throw new UpstreamParseError(
        'adb',
        facet.name,
        `${label} has more than ${page} pages`,
        result.url,
      );
    }
    result = await session.post(
      result,
      { ...next, ...paging.ticked },
      paging.others,
      paging.signal,
    );
  }
  // One page of results carries no navigation and so no total: the page is the answer.
  if (total !== null && found.size !== total) {
    throw new UpstreamParseError(
      'adb',
      facet.name,
      `${label}: its results state ${total}, the walk read ${found.size}`,
      result.url,
    );
  }
  return { found, last: result };
}
