/**
 * Which passages of a notice say what the notice is about (legacy D45).
 *
 * A notice is mostly boilerplate: "Interested eligible bidders may obtain
 * further information from…" appears near-verbatim in thousands. Averaging a
 * notice's chunks into one query vector — the legacy's first approach —
 * produced a centroid dominated by those shared paragraphs: every notice ended
 * up near every other, scores collapsed into a 0.920–0.921 band on the
 * deployed archive, and the passage shown as the reason was about where to
 * collect the bidding documents. So passages are picked, not averaged, on two
 * axes that are both necessary:
 *
 * - rarity, measured against the corpus (near-duplicates in *other* notices,
 *   counted in pgvector) rather than guessed from a stop list of template
 *   phrases, which would rot the first time a borrower reworded one;
 * - topicality, overlap with the notice's own title. Rarity alone chose
 *   "Lot 1: US$1,250,000 net of the Bidders other commitments" for an
 *   irrigation scheme — unique, and a description of nothing.
 *
 * Rarity filters, topicality ranks. Nothing here embeds anything: every vector
 * is already stored.
 */

/** Chunks considered, from the top of the notice: the object of the procurement is stated first. */
export const CANDIDATE_CHUNKS = 12;

/**
 * Cosine similarity above which two passages are the same template text, not
 * two documents making the same point. Deliberately high: a lower value would
 * punish a passage for being about irrigation in a corpus with a lot of it.
 */
export const DUPLICATE_THRESHOLD = 0.93;

/** Other notices sharing a passage above which it is boilerplate whatever its topic. */
export const BOILERPLATE_DUPLICATES = 8;

/**
 * Neighbours examined per duplicate count. Counts only rank candidates against
 * each other, so the ceiling matters more than precision: a passage that hits
 * it is boilerplate whatever the true total.
 */
export const DUPLICATE_SCAN = 40;

/**
 * Passages used as query vectors. One is not enough: the rarest sentence of a
 * tender is often a figure; the ones about the work pull in neighbours that
 * are about the work too.
 */
export const QUERY_CHUNKS = 3;

/**
 * Words shared by every title, removed so title overlap measures the trade
 * rather than the grammar. Not a boilerplate list: short, and observable in
 * the titles themselves.
 */
const TITLE_STOPWORDS: ReadonlySet<string> = new Set([
  'the',
  'of',
  'and',
  'for',
  'in',
  'to',
  'a',
  'an',
  'on',
  'at',
  'by',
  'with',
  'procurement',
  'supply',
  'services',
  'service',
  'works',
  'work',
  'contract',
  'project',
  'consulting',
  'consultancy',
  'consultant',
  'tender',
  'bid',
  'bids',
  'notice',
  'award',
  'lot',
  'no',
  'phase',
  'part',
]);

/** Letters only, three or more: figures are what two copies of a template differ in. */
const WORD = /\p{L}{3,}/gu;

export function titleWords(text: string): Set<string> {
  const words = new Set<string>();
  for (const match of text.toLowerCase().matchAll(WORD)) {
    if (!TITLE_STOPWORDS.has(match[0])) {
      words.add(match[0]);
    }
  }
  return words;
}

/** Title words (`titleWords(title)`) a passage repeats. */
export function topicalityOf(content: string, wanted: ReadonlySet<string>): number {
  let topicality = 0;
  for (const word of titleWords(content)) {
    if (wanted.has(word)) {
      topicality += 1;
    }
  }
  return topicality;
}

export interface PassageCandidate {
  chunkId: string;
  content: string;
  embedding: number[];
  /** Other notices holding a near-duplicate; `DUPLICATE_SCAN` when unknown. */
  duplicates: number;
}

export interface Representative extends PassageCandidate {
  /** Title words the passage repeats; zero is common and not disqualifying ("Lot 2" gives no signal). */
  topicality: number;
  /** Candidates compared to reach it — kept because a choice nobody can check is not a justification. */
  considered: number;
  /** Even the best candidate is common across the corpus: a two-line cancellation, a blank template. */
  isBoilerplate: boolean;
}

/**
 * The `count` most representative passages, best first. Boilerplate is
 * excluded rather than ranked down — otherwise a template paragraph repeating
 * a title word would outrank a specific sentence that does not — unless every
 * candidate is boilerplate, in which case the least common of them is the
 * honest answer. Ties keep the notice's own order.
 */
export function chooseRepresentatives(
  candidates: readonly PassageCandidate[],
  title: string,
  count: number = QUERY_CHUNKS,
): Representative[] {
  const wanted = titleWords(title);
  const scored = candidates.map((candidate) => ({
    ...candidate,
    topicality: topicalityOf(candidate.content, wanted),
    considered: candidates.length,
    isBoilerplate: candidate.duplicates >= DUPLICATE_SCAN,
  }));
  const distinctive = scored.filter((item) => item.duplicates < BOILERPLATE_DUPLICATES);
  const pool = distinctive.length > 0 ? distinctive : scored;
  return pool
    .sort((left, right) => right.topicality - left.topicality || left.duplicates - right.duplicates)
    .slice(0, count);
}
