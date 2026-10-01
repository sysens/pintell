import type { CanonicalRequirementKey, RequirementDraft } from '@pintell/contracts';

import { canonical } from '../../text/canonical.js';
import { splitSentences } from '../../text/sentences.js';
import { RULES } from './rules.js';

/**
 * L1 — qualification criteria read from the notice body by rule, not by model.
 *
 * It runs before any language model, costs nothing, takes about a millisecond
 * and needs no API key: whatever L1 establishes, L2 is never asked (and never
 * billed) for, and the product can still answer when the key is missing or
 * the budget is spent. Rules are viable because procurement English is
 * unusually regular — World Bank templates spell every number twice, "two
 * (2)", "USD 22,400,000.00 (Twenty-two million …)".
 *
 * It does not infer what the notice does not state. Measured over 600 CIS
 * Invitation for Bids notices: 20% state a bid security, 4% an average annual
 * turnover, 4% a similar-contract requirement, 3% liquid assets — 23% carry at
 * least one. Three notices in four yield nothing, by the nature of the corpus:
 * the criteria are in Section III of a bidding document, which is L3's job.
 */

type Labels = Readonly<Record<'en' | 'uz' | 'ru', string>>;

/** The criterion named for the reader. Only labels are translated; the quote never is. */
const LABELS: Readonly<Partial<Record<CanonicalRequirementKey, Labels>>> = {
  annual_turnover_avg: {
    en: 'Average annual turnover',
    uz: 'Oʻrtacha yillik aylanma',
    ru: 'Среднегодовой оборот',
  },
  liquid_assets: {
    en: 'Liquid assets / cash flow',
    uz: 'Likvid aktivlar / pul oqimi',
    ru: 'Ликвидные активы / денежный поток',
  },
  similar_contracts_count: {
    en: 'Similar contracts',
    uz: 'Oʻxshash shartnomalar',
    ru: 'Аналогичные контракты',
  },
  bid_security: {
    en: 'Bid security',
    uz: 'Taklif taʼminoti',
    ru: 'Обеспечение заявки',
  },
};

/** The evidence-quote limit of `requirementDraftSchema`; a longer "sentence" is a failed split. */
const MAX_QUOTE_CHARS = 4000;

/**
 * A clause ending in a colon has its figure in what follows — "accompanied by
 * a Bid Security in the amount of:" with the sum in the next paragraph is a
 * recurring real shape. Joining only across a colon is deliberate: it is the
 * punctuation that states continuation, so the amount picked up is the one
 * the clause pointed at rather than the next number on the page.
 */
const CONTINUES_RE = /:\s*\.?\s*$/;

function candidates(fragments: readonly string[], index: number): string[] {
  const sentence = fragments[index] ?? '';
  const next = fragments[index + 1];
  return CONTINUES_RE.test(sentence) && next !== undefined
    ? [sentence, `${sentence} ${next}`]
    : [sentence];
}

function plausibleYear(year: number | null | undefined): number | null {
  return year !== null &&
    year !== undefined &&
    Number.isInteger(year) &&
    year >= 1900 &&
    year <= 2200
    ? year
    : null;
}

export interface L1Options {
  /**
   * The notice's publication year, which turns "within the last five years"
   * into a completion-year floor. Without it the window is dropped — never
   * computed against today.
   */
  readonly referenceYear?: number | null | undefined;
}

/**
 * Every criterion L1 can establish from one notice body, at most one per key.
 * When two sentences state the same criterion — notices restate the headline
 * figures in the qualification paragraph — the first is kept.
 *
 * Quotes are copied out of the very canonical string the rules matched, so a
 * rule's quote always grounds against the notice it came from.
 */
export function extractL1(
  rawNotice: string | null | undefined,
  options: L1Options = {},
): RequirementDraft[] {
  const text = canonical(rawNotice);
  if (text === '') {
    return [];
  }
  const referenceYear = plausibleYear(options.referenceYear);
  const fragments = splitSentences(text);
  const found = new Map<string, RequirementDraft>();
  fragments.forEach((_, index) => {
    for (const candidate of candidates(fragments, index)) {
      if (candidate.length > MAX_QUOTE_CHARS) {
        continue;
      }
      for (const rule of RULES) {
        const match = rule(candidate, referenceYear);
        const labels = match === null ? undefined : LABELS[match.key];
        if (match === null || labels === undefined || found.has(match.key)) {
          continue;
        }
        found.set(match.key, {
          key: match.key,
          label: labels.en,
          labelUz: labels.uz,
          labelRu: labels.ru,
          expression: match.expression,
          appliesTo: 'single',
          isMandatory: match.isMandatory,
          importance: match.importance,
          evidenceQuote: candidate,
          // A rule either matched the sentence or it did not; there is no
          // degree of belief to report, and nothing here needs human review.
          confidence: 1,
        });
      }
    }
  });
  return [...found.values()];
}
