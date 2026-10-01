import type { Effort } from '../core/models.js';

/**
 * Which model answers a question — rules, not a classifier. A classifier in
 * front of the model would add a metered call and a failure mode to decide
 * something a dozen words decide.
 *
 * The default is the capable tier: an unrecognised question goes deep. A
 * lookup answered by the deep model costs cents; an analysis answered by the
 * cheap one costs a wrong-shaped answer the citation schema cannot catch. The
 * fast tier does nothing until a deployment configures it (the legacy chat ran
 * on Haiku and its Uzbek came back ungrammatical).
 */

/** Comparison, judgement, causation and risk: work across several passages. */
export const DEEP_WORDS: readonly string[] = [
  // English
  'compare',
  'comparison',
  'evaluate',
  'evaluation',
  'assess',
  'assessment',
  'analyse',
  'analyze',
  'analysis',
  'eligibility',
  'eligible',
  'qualify',
  'qualifies',
  'risk',
  'risks',
  'why',
  'difference',
  'differences',
  'trend',
  'trends',
  'recommend',
  'recommendation',
  'implication',
  'implications',
  'range',
  'typical',
  'typically',
  'average',
  'summarise',
  'summarize',
  // Uzbek (Latin)
  'taqqosla',
  'taqqoslang',
  'solishtir',
  'solishtiring',
  'baho',
  'baholang',
  'tahlil',
  'xavf',
  'xavflar',
  'nega',
  'nima uchun',
  'farq',
  'farqi',
  'tavsiya',
  'odatda',
  "o'rtacha",
  'ortacha',
  'muvofiq',
  'mos',
  // Russian
  'сравнить',
  'сравните',
  'сравнение',
  'оценить',
  'оцените',
  'оценка',
  'анализ',
  'проанализировать',
  'проанализируйте',
  'риск',
  'риски',
  'почему',
  'разница',
  'различия',
  'рекомендация',
  'порекомендуйте',
  'обычно',
  'средний',
  'соответствует',
  'соответствие',
  'диапазон',
];

/** One field, one row, one answer. Only reaches the fast tier when no deep word fired. */
export const FAST_WORDS: readonly string[] = [
  // English
  'contact',
  'email',
  'e-mail',
  'phone',
  'telephone',
  'address',
  'deadline',
  'closing',
  'date',
  'when',
  'who',
  'where',
  'country',
  'reference',
  'id',
  'title',
  'name',
  'language',
  'currency',
  // Uzbek (Latin)
  'aloqa',
  'pochta',
  'telefon',
  'manzil',
  'muddat',
  'muddati',
  'sana',
  'qachon',
  'kim',
  'kimning',
  'qayerda',
  'davlat',
  'raqam',
  'nomi',
  // Russian
  'контакт',
  'почта',
  'электронная',
  'телефон',
  'адрес',
  'срок',
  'дедлайн',
  'дата',
  'когда',
  'кто',
  'где',
  'страна',
  'номер',
  'название',
];

/** A reader who writes three lines is not asking for a phone number. */
export const LONG_QUESTION_WORDS = 25;

/**
 * Words of a question, folded. Apostrophe variants inside a word (o'rtacha,
 * oʻrtacha, o’rtacha) are one spelling, and matching is on whole words: `risk`
 * inside `brisk` is not a risk question (legacy D39). Hyphens split, so
 * `e-mail` is matched as the phrase `e mail`.
 */
export function questionWords(text: string): string[] {
  return (
    text
      .toLowerCase()
      .replace(/[\u02bb\u02bc\u2018\u2019`]/gu, "'")
      .match(/[\p{L}\p{N}]+(?:'[\p{L}\p{N}]+)*/gu) ?? []
  );
}

/** Phrases, as word sequences, so multi-word entries ("nima uchun") can match — the legacy set never could. */
function phraseMatcher(entries: readonly string[]): (words: readonly string[]) => boolean {
  const phrases = entries.map(questionWords);
  return (words) =>
    phrases.some((phrase) =>
      words.some((_, start) => phrase.every((word, offset) => words[start + offset] === word)),
    );
}

const hasDeepWord = phraseMatcher(DEEP_WORDS);
const hasFastWord = phraseMatcher(FAST_WORDS);

export type RouteTier = 'fast' | 'deep';

export interface TierSettings {
  model: string;
  effort: Effort;
}

export interface Route {
  tier: RouteTier;
  model: string;
  effort: Effort;
  /** The rule that decided it, reported on the answer so routing can be measured. */
  reason: string;
}

export interface RoutingInput {
  question: string;
  noticeId: string | null;
  historyTurns: number;
  deep: TierSettings;
  /** Null until a deployment opts into a cheaper tier. */
  fast: TierSettings | null;
}

/**
 * The rule that fires, hardest first: any analysis word, then length, then a
 * lookup word, then the scope tie-break. A general lookup ("what are the
 * deadlines") still reads across notices, so the cheap tier gets a lookup word
 * only when the reader is standing on one tender.
 */
export function classifyQuestion(
  question: string,
  noticeId: string | null,
  historyTurns: number,
): string {
  const words = questionWords(question);
  if (hasDeepWord(words)) {
    return 'analysis:word';
  }
  if (words.length > LONG_QUESTION_WORDS) {
    return 'analysis:length';
  }
  if (hasFastWord(words)) {
    return noticeId === null ? 'analysis:unscoped' : 'lookup:word';
  }
  if (noticeId !== null && historyTurns === 0) {
    return 'lookup:scoped_opener';
  }
  return 'analysis:default';
}

export function routeQuestion(input: RoutingInput): Route {
  const reason = classifyQuestion(input.question, input.noticeId, input.historyTurns);
  if (reason.startsWith('lookup')) {
    if (input.fast === null) {
      // Reported honestly rather than as a deep decision the router did not make.
      return { tier: 'deep', ...input.deep, reason: `${reason}:no_fast_model` };
    }
    return { tier: 'fast', ...input.fast, reason };
  }
  return { tier: 'deep', ...input.deep, reason };
}
