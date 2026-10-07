import type {
  ComparableValue,
  ComparisonOp,
  ExpressionNode,
  RecordFilter,
} from '@pintell/contracts';

import { formatValue, OPERATOR_SYMBOLS } from './format.js';

/**
 * A requirement tree as a sentence, with no bidder involved.
 *
 * The trace explains a requirement *after* it has been evaluated — "why did
 * this bidder fail". The operator console and the criteria list ask the
 * question before that: "what does this tender demand?". Raw JSON is what they
 * would otherwise show, and a nested `all` of `count` nodes with filters is
 * four levels of braces describing one sentence of a bidding document.
 *
 * The output is a token list so the interface can localise it: keywords and
 * operators are translated, values formatted in the reader's locale, while
 * subjects and fields (keys, labels, entity names taken from the source) are
 * shown as written. `text` is the English rendering of the same tokens.
 */

export type DescriptionKeyword =
  'count' | 'at_least_one' | 'where' | 'and' | 'or' | 'not' | 'nothing';

export type DescriptionToken =
  /** The thing a condition is about: a label, else the key or entity it stands for. */
  | { readonly type: 'subject'; readonly text: string; readonly source: 'label' | 'key' | 'entity' }
  /** A record field a filter reads. */
  | { readonly type: 'field'; readonly text: string }
  | { readonly type: 'keyword'; readonly keyword: DescriptionKeyword; readonly text: string }
  | { readonly type: 'operator'; readonly op: ComparisonOp; readonly text: string }
  | { readonly type: 'value'; readonly value: ComparableValue; readonly text: string }
  | { readonly type: 'unit'; readonly text: string }
  | { readonly type: 'punctuation'; readonly text: string };

export interface Description {
  readonly tokens: readonly DescriptionToken[];
  /** English fallback: the tokens' text joined. */
  readonly text: string;
}

const KEYWORD_TEXT: Readonly<Record<DescriptionKeyword, string>> = {
  count: 'count',
  at_least_one: 'at least one',
  where: 'where',
  and: 'and',
  or: 'or',
  not: 'not',
  nothing: 'nothing',
};

const keyword = (word: DescriptionKeyword): DescriptionToken => ({
  type: 'keyword',
  keyword: word,
  text: KEYWORD_TEXT[word],
});
const punctuation = (text: string): DescriptionToken => ({ type: 'punctuation', text });
const operator = (op: ComparisonOp): DescriptionToken => ({
  type: 'operator',
  op,
  text: OPERATOR_SYMBOLS[op],
});
const value = (raw: ComparableValue): DescriptionToken => ({
  type: 'value',
  value: raw,
  text: formatValue(raw),
});
const SPACE = punctuation(' ');

function nonEmpty(text: string | undefined): string | null {
  return text === undefined || text.trim() === '' ? null : text;
}

function subject(
  label: string | undefined,
  fallback: string,
  source: 'key' | 'entity',
): DescriptionToken {
  const named = nonEmpty(label);
  return named === null
    ? { type: 'subject', text: fallback, source }
    : { type: 'subject', text: named, source: 'label' };
}

function filters(where: readonly RecordFilter[] | undefined): DescriptionToken[] {
  if (where === undefined || where.length === 0) {
    return [];
  }
  const tokens: DescriptionToken[] = [SPACE, keyword('where'), SPACE];
  where.forEach((filter, index) => {
    if (index > 0) {
      tokens.push(punctuation(', '));
    }
    tokens.push({ type: 'field', text: filter.field }, SPACE, operator(filter.op), SPACE);
    // Alternatives read as "water_supply or sewerage".
    const values: readonly ComparableValue[] = Array.isArray(filter.value)
      ? filter.value
      : [filter.value];
    values.forEach((raw, position) => {
      if (position > 0) {
        tokens.push(SPACE, keyword('or'), SPACE);
      }
      tokens.push(value(raw));
    });
  });
  return tokens;
}

function group(
  label: string | undefined,
  children: readonly ExpressionNode[],
  joiner: 'and' | 'or',
): DescriptionToken[] {
  const named = nonEmpty(label);
  if (children.length === 0) {
    // Unreachable through the schema, which refuses empty groups; a blank cell
    // would read as "no requirement", the one meaning it must not have.
    return named === null
      ? [punctuation('('), keyword(joiner), punctuation(': '), keyword('nothing'), punctuation(')')]
      : [{ type: 'subject', text: named, source: 'label' }];
  }
  const tokens: DescriptionToken[] =
    named === null ? [] : [{ type: 'subject', text: named, source: 'label' }, punctuation(': ')];
  children.forEach((child, index) => {
    if (index > 0) {
      tokens.push(SPACE, keyword(joiner), SPACE);
    }
    // Every operand is parenthesised, so "and" and "or" can never be misread.
    tokens.push(punctuation('('), ...describeTokens(child), punctuation(')'));
  });
  return tokens;
}

function describeTokens(node: ExpressionNode): DescriptionToken[] {
  switch (node.kind) {
    case 'scalar': {
      const tokens = [
        subject(node.label, node.key, 'key'),
        SPACE,
        operator(node.op),
        SPACE,
        value(node.value),
      ];
      const unit = nonEmpty(node.unit);
      return unit === null ? tokens : [...tokens, SPACE, { type: 'unit', text: unit }];
    }
    case 'exists':
      // `exists` evaluates as `count >= 1`, so it reads as that rather than as
      // a separate concept an operator has to learn.
      return [
        keyword('at_least_one'),
        SPACE,
        subject(node.label, node.entity, 'entity'),
        ...filters(node.where),
      ];
    case 'count':
      return [
        subject(node.label, node.entity, 'entity'),
        punctuation(': '),
        keyword('count'),
        SPACE,
        operator(node.op),
        SPACE,
        value(node.value),
        ...filters(node.where),
      ];
    case 'all':
      return group(node.label, node.children, 'and');
    case 'any':
      return group(node.label, node.children, 'or');
    case 'not': {
      const named = nonEmpty(node.label);
      const head: DescriptionToken =
        named === null ? keyword('not') : { type: 'subject', text: named, source: 'label' };
      return [head, punctuation(': '), ...describeTokens(node.child)];
    }
  }
}

/** Renders an expression as localisable tokens plus an English sentence. */
export function describe(node: ExpressionNode): Description {
  const tokens = describeTokens(node);
  return { tokens, text: tokens.map((token) => token.text).join('') };
}
