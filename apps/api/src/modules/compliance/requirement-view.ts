import type { ExpressionNode, LocalizedText, Locale, RequirementRow } from '@pintell/contracts';
import {
  describe,
  requirementSection,
  type DescriptionKeyword,
  type DescriptionToken,
} from '@pintell/domain/compliance';

import type { VisibleRequirement } from './visible-requirements.js';

/**
 * The grammar words of a described expression. Subjects, fields and values
 * stay as the source wrote them; only these connective words are translated,
 * so the sentence is produced by the same code that evaluates the tree.
 */
const KEYWORDS: Readonly<
  Record<Exclude<Locale, 'en'>, Readonly<Record<DescriptionKeyword, string>>>
> = {
  uz: {
    count: 'soni',
    at_least_one: 'kamida bitta',
    where: 'bunda',
    and: 'va',
    or: 'yoki',
    not: 'emas',
    nothing: 'hech narsa',
  },
  ru: {
    count: 'количество',
    at_least_one: 'хотя бы один',
    where: 'где',
    and: 'и',
    or: 'или',
    not: 'не',
    nothing: 'ничего',
  },
};

const BOOLEANS: Readonly<Record<Locale, readonly [yes: string, no: string]>> = {
  en: ['yes', 'no'],
  uz: ['ha', "yo'q"],
  ru: ['да', 'нет'],
};

/** The vocabulary's names of requirement keys, by key (`KeyLabelsRepository`). */
export type KeyLabels = ReadonlyMap<string, LocalizedText>;

const NO_LABELS: KeyLabels = new Map();

function tokenText(token: DescriptionToken, locale: Locale, labels: KeyLabels): string {
  if (token.type === 'subject' && token.source === 'key') {
    const named = labels.get(token.text)?.[locale].trim() ?? '';
    return named === '' ? token.text : named;
  }
  if (token.type === 'keyword' && locale !== 'en') {
    return KEYWORDS[locale][token.keyword];
  }
  if (token.type === 'value' && typeof token.value === 'boolean') {
    const [yes, no] = BOOLEANS[locale];
    return token.value ? yes : no;
  }
  return token.text;
}

/** The expression as one sentence in `locale`. */
export function describeIn(
  expression: ExpressionNode,
  locale: Locale,
  labels: KeyLabels = NO_LABELS,
): string {
  return describe(expression)
    .tokens.map((token) => tokenText(token, locale, labels))
    .join('');
}

/** The keys an expression names as its subjects: what `KeyLabelsRepository` is asked for. */
export function subjectKeys(expression: ExpressionNode): string[] {
  return describe(expression).tokens.flatMap((token) =>
    token.type === 'subject' && token.source === 'key' ? [token.text] : [],
  );
}

export function labelsOf(
  row: Pick<VisibleRequirement, 'label' | 'labelUz' | 'labelRu'>,
): LocalizedText {
  return { en: row.label, uz: row.labelUz, ru: row.labelRu };
}

/** The label in the reader's language, the English one when a translation is blank. */
export function labelIn(
  row: Pick<VisibleRequirement, 'label' | 'labelUz' | 'labelRu'>,
  locale: Locale,
): string {
  const localized = labelsOf(row)[locale].trim();
  return localized === '' ? row.label : localized;
}

/** One criterion as the contract shows it to a vendor. */
export function toRequirementRow(
  row: VisibleRequirement,
  organizationId: string,
  locale: Locale,
  labels: KeyLabels = NO_LABELS,
): RequirementRow {
  return {
    id: row.id,
    key: row.key,
    labels: labelsOf(row),
    description: describeIn(row.expression, locale, labels),
    expression: row.expression,
    importance: row.importance,
    isMandatory: row.isMandatory,
    appliesTo: row.appliesTo,
    layer: row.layer,
    grounding: row.grounding,
    evidenceQuote: row.evidenceQuote,
    sourceDocumentId: row.sourceDocumentId,
    scanCheck: row.scanCheck,
    section: requirementSection(row.sourceKind),
    confidence: row.confidence,
    reviewStatus: row.reviewStatus,
    isPrivate: row.ownerOrganizationId !== null && row.ownerOrganizationId === organizationId,
  };
}
