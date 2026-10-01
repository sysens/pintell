import { escapeRegExp, normaliseForKeywords } from './text.js';

/**
 * Whether a keyword occurs in a text as a word, rather than inside one.
 *
 * Both classifiers used to ask `phrase in haystack`, which on a normalised
 * string is a substring test. Measured over the 11,771 mirrored consulting
 * notices (legacy D39), five keywords did nearly all the damage:
 *
 * | keyword     | false hits | hiding inside                          |
 * |-------------|-----------:|----------------------------------------|
 * | `formation` | 3,785      | information (3,594 of them)            |
 * | `gis`       | 3,137      | registry, registration, legislation    |
 * | `erp`       | 2,088      | enterprise, interpersonal              |
 * | `event`     | 203        | prevention                             |
 * | `audit`     | 40         | auditorium                             |
 *
 * The fix is a leading word boundary plus a whitelisted suffix, and both halves
 * are load-bearing. The boundary kills every row above; the whitelist keeps the
 * inflections that are real matches (`audits`, `auditor`, `architecture`,
 * `digitalization`). A plain `\b…\b` match was measured losing about as many
 * true matches as it removed false ones.
 *
 * Multi-word phrases keep the substring test: two words cannot hide inside one,
 * and requiring a boundary at both ends would lose `supply and delivery of`
 * inside a longer sentence for no benefit.
 */

/**
 * Endings a keyword may grow without becoming a different word. A whitelist and
 * not `\w*`: `audit` + `orium` is a lecture hall, and it put furniture contracts
 * in front of vendors reading an audit tender.
 */
const SUFFIXES = [
  's',
  'es',
  'ed',
  'ing',
  'ings',
  'ion',
  'ions',
  'or',
  'ors',
  'er',
  'ers',
  'ure',
  'ures',
  'al',
  'ally',
  'ization',
  'izations',
  'isation',
  'isations',
  'ment',
  'ments',
] as const;

const SUFFIX_GROUP = `(?:${[...SUFFIXES].sort((a, b) => b.length - a.length).join('|')})?`;

/** A keyword compiled once; the tables are scored over tens of thousands of notices per pass. */
export interface CompiledKeyword {
  readonly phrase: string;
  readonly weight: number;
  /** Multi-word phrases are trusted anywhere; single words only in the title (subcategories). */
  readonly isPhrase: boolean;
  readonly test: (haystack: string) => boolean;
}

/**
 * A keyword never counts when negated by a preceding "non": once the Services
 * table's `non-consulting` could match at all, `consulting serv` matched inside
 * the same words and tied it, so the one signal for non-consulting services
 * voted for consulting too.
 */
const NOT_NEGATED = String.raw`(?<!\bnon )`;

function compile(rawPhrase: string, weight: number): CompiledKeyword {
  const phrase = normaliseForKeywords(rawPhrase).trim();
  if (phrase === '') {
    throw new Error(`Keyword "${rawPhrase}" normalises to nothing`);
  }
  const isPhrase = phrase.includes(' ');
  const source = isPhrase
    ? `${NOT_NEGATED}${escapeRegExp(phrase)}`
    : `${NOT_NEGATED}\\b${escapeRegExp(phrase)}${SUFFIX_GROUP}\\b`;
  const pattern = new RegExp(source);
  return { phrase, weight, isPhrase, test: (haystack) => pattern.test(haystack) };
}

/** Compiles a `[phrase, weight]` table. Throws on an entry that could never match. */
export function compileKeywords(
  entries: readonly (readonly [string, number])[],
): readonly CompiledKeyword[] {
  return entries.map(([phrase, weight]) => compile(phrase, weight));
}

/**
 * Whether `phrase` occurs in `haystack` as a word, not inside one. Both sides
 * are normalised here, so callers may pass raw text; the classifiers use the
 * compiled tables instead to avoid recompiling per notice.
 */
export function containsKeyword(phrase: string, haystack: string): boolean {
  return compile(phrase, 1).test(normaliseForKeywords(haystack));
}

/** Per-bucket keyword scores, in table order (ties resolve to the earlier bucket). */
export type KeywordScores<K extends string> = Map<K, number>;

/**
 * Scores a normalised title and body against a table of buckets. The title
 * counts double because it is the notice's own summary of itself; the body is
 * read at single weight so a long document cannot outvote it.
 */
export function scoreKeywords<K extends string>(
  table: ReadonlyMap<K, readonly CompiledKeyword[]>,
  primary: string,
  body: string,
  options: { phrasesOnlyInBody: boolean },
): KeywordScores<K> {
  const scores: KeywordScores<K> = new Map();
  for (const [bucket, keywords] of table) {
    let score = 0;
    for (const keyword of keywords) {
      if (keyword.test(primary)) {
        score += keyword.weight * 2;
      } else if ((keyword.isPhrase || !options.phrasesOnlyInBody) && keyword.test(body)) {
        score += keyword.weight;
      }
    }
    if (score > 0) {
      scores.set(bucket, score);
    }
  }
  return scores;
}

/** The highest-scoring bucket; the earliest one wins a tie, as the legacy `max` did. */
export function topBucket<K extends string>(scores: KeywordScores<K>): [K, number] | null {
  let best: [K, number] | null = null;
  for (const entry of scores) {
    if (best === null || entry[1] > best[1]) {
      best = entry;
    }
  }
  return best;
}

/** The second bucket once sorted by score (stable), for the rationale. */
export function runnerUp<K extends string>(
  scores: KeywordScores<K>,
): { bucket: K; score: number } | null {
  const ranked = [...scores].sort((left, right) => right[1] - left[1]);
  const second = ranked[1];
  return second === undefined ? null : { bucket: second[0], score: second[1] };
}

/**
 * Confidence of a keyword verdict: the winner's share of all signal, damped by
 * how much signal there was at all, so two weak hits never read as certainty.
 */
export function keywordConfidence(best: number, total: number, saturation: number): number {
  if (best <= 0 || total <= 0) {
    return 0;
  }
  const share = best / total;
  const strength = Math.min(1, best / saturation);
  return Math.round(share * strength * 1000) / 1000;
}
