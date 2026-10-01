import type { SaveManualNoticeInput } from '@pintell/api-client';
import {
  isNumberedSource,
  manualNoticeInputSchema,
  noticeIdForBankNumber,
} from '@pintell/contracts';
import type { z } from 'zod';

import type { NoticeBodyCandidate } from './candidate';
import { ROW_SECTION_NAMES, ROW_SECTIONS, type NoticeDraft, type RowSection } from './draft';
import { prepareDraft } from './to-body';

/** Why a value cannot be saved; rendered next to its field by `useNoticeProblemText`. */
export type Problem =
  | { code: 'required' }
  | { code: 'tooLong'; max: number }
  | { code: 'tooShort'; min: number }
  | { code: 'tooMany'; max: number }
  | { code: 'tooSmall'; min: number }
  | { code: 'tooLarge'; max: number }
  | { code: 'notBelow'; max: number }
  | { code: 'invalidUrl' }
  | { code: 'invalidDate' }
  | { code: 'invalidNumber' }
  | { code: 'wholeNumber' }
  | { code: 'invalidTime' }
  | { code: 'invalidTimeZone' }
  | { code: 'invalidCurrency' }
  | { code: 'invalidId' }
  | { code: 'invalidBankNumber' }
  | { code: 'amountWithCurrency' }
  | { code: 'deadlineNeedsDate' }
  | { code: 'funderOnlyOther' }
  | { code: 'bankNumberNeedsBank' }
  | { code: 'consultingOnly' }
  | { code: 'invalid' };

/**
 * Problems by key: a contract path without list indexes (`title`,
 * `opportunity.submission.format`, `countries`), or `<row key>.<field>` for a field of a
 * repeatable row (`row-7.amount`); a whole list is reported under its own path.
 */
export type DraftProblems = ReadonlyMap<string, Problem>;

export type DraftCheck =
  { ok: true; body: SaveManualNoticeInput } | { ok: false; problems: DraftProblems };

export const NO_PROBLEMS: DraftProblems = new Map();

/** The key of a field inside a repeatable row. */
export const rowFieldKey = (rowKey: string, field: string): string => `${rowKey}.${field}`;

const isString = (segment: PropertyKey): segment is string => typeof segment === 'string';

function keyOf(path: readonly PropertyKey[], rowKeys: Record<RowSection, string[]>): string {
  for (const section of ROW_SECTION_NAMES) {
    const prefix: readonly string[] = ROW_SECTIONS[section];
    const index = path[prefix.length];
    const inside = prefix.every((segment, at) => path[at] === segment);
    if (inside && typeof index === 'number') {
      const rowKey = rowKeys[section][index];
      const field = path
        .slice(prefix.length + 1)
        .filter(isString)
        .join('.');
      if (rowKey !== undefined) {
        return field === '' ? rowKey : rowFieldKey(rowKey, field);
      }
    }
  }
  return path.filter(isString).join('.');
}

const CUSTOM_PROBLEMS: Readonly<Record<string, Problem>> = {
  deadlineTimeZone: { code: 'invalidTimeZone' },
  funderName: { code: 'funderOnlyOther' },
  bankNoticeNumber: { code: 'bankNumberNeedsBank' },
  subcategory: { code: 'consultingOnly' },
  consultingAudience: { code: 'consultingOnly' },
  deadlineDate: { code: 'deadlineNeedsDate' },
  currency: { code: 'amountWithCurrency' },
  estimatedValue: { code: 'amountWithCurrency' },
};

const PATTERN_PROBLEMS: Readonly<Record<string, Problem>> = {
  deadlineTime: { code: 'invalidTime' },
  projectId: { code: 'invalidId' },
  currency: { code: 'invalidCurrency' },
};

/** Translates a contract issue into what the operator is told, by the field it is on. */
function problemOf(issue: z.core.$ZodIssue): Problem {
  const field = issue.path.filter(isString).at(-1) ?? '';
  switch (issue.code) {
    case 'custom':
      return CUSTOM_PROBLEMS[field] ?? { code: 'invalid' };
    case 'too_big': {
      const max = Number(issue.maximum);
      if (issue.origin === 'array') {
        return { code: 'tooMany', max };
      }
      if (issue.origin === 'number') {
        return issue.inclusive === false ? { code: 'notBelow', max } : { code: 'tooLarge', max };
      }
      return { code: 'tooLong', max };
    }
    case 'too_small': {
      const min = Number(issue.minimum);
      if (issue.origin === 'number') {
        return { code: 'tooSmall', min };
      }
      if (field === 'currency') {
        return { code: 'invalidCurrency' };
      }
      return min <= 1 ? { code: 'required' } : { code: 'tooShort', min };
    }
    case 'invalid_type':
      return issue.expected === 'int' ? { code: 'wholeNumber' } : { code: 'required' };
    case 'invalid_format':
      if (issue.format === 'url') {
        return { code: 'invalidUrl' };
      }
      if (issue.format === 'date') {
        return { code: 'invalidDate' };
      }
      return PATTERN_PROBLEMS[field] ?? { code: 'invalid' };
    case 'invalid_value':
    case 'not_multiple_of':
    case 'unrecognized_keys':
    case 'invalid_union':
    case 'invalid_key':
    case 'invalid_element':
      return { code: 'invalid' };
  }
}

/**
 * The rules between fields that the contract checks too. Its `superRefine` only runs once
 * every field parses, so without these an operator would meet them one save at a time.
 */
function crossFieldProblems(candidate: NoticeBodyCandidate): [string, Problem][] {
  const found: [string, Problem][] = [];
  const { source, bankNoticeNumber } = candidate;
  if (
    bankNoticeNumber !== null &&
    isNumberedSource(source) &&
    noticeIdForBankNumber(source, bankNoticeNumber) === null
  ) {
    found.push(['bankNoticeNumber', { code: 'invalidBankNumber' }]);
  }
  if ((candidate.estimatedValue === null) !== (candidate.currency === null)) {
    const missing = candidate.currency === null ? 'currency' : 'estimatedValue';
    found.push([missing, { code: 'amountWithCurrency' }]);
  }
  if (
    candidate.deadlineDate === null &&
    (candidate.deadlineTime !== null || candidate.deadlineTimeZone !== null)
  ) {
    found.push(['deadlineDate', { code: 'deadlineNeedsDate' }]);
  }
  return found;
}

/**
 * Checks the draft with the contract's own `manualNoticeInputSchema` and returns either
 * the request body or every problem, placed on the field or row field it belongs to.
 */
export function checkDraft(draft: NoticeDraft): DraftCheck {
  const { candidate, rowKeys, unreadableNumbers } = prepareDraft(draft);
  const problems = new Map<string, Problem>();
  const add = (key: string, problem: Problem) => {
    if (!problems.has(key)) {
      problems.set(key, problem);
    }
  };
  // An unreadable number is sent as null; say why before "required" or a pairing rule does.
  for (const key of unreadableNumbers) {
    add(key, { code: 'invalidNumber' });
  }
  for (const [key, problem] of crossFieldProblems(candidate)) {
    add(key, problem);
  }
  const parsed = manualNoticeInputSchema.safeParse(candidate);
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      add(keyOf(issue.path, rowKeys), problemOf(issue));
    }
  }
  if (parsed.success && problems.size === 0) {
    const body: SaveManualNoticeInput = parsed.data;
    return { ok: true, body };
  }
  return { ok: false, problems };
}

/**
 * What the form shows. Before the first save attempt only a bank number the bank cannot
 * have issued is shown (it is certain as soon as it is typed); after it, everything.
 */
export function visibleProblems(check: DraftCheck, submitted: boolean): DraftProblems {
  if (check.ok) {
    return NO_PROBLEMS;
  }
  if (submitted) {
    return check.problems;
  }
  const bankNumber = check.problems.get('bankNoticeNumber');
  return bankNumber?.code === 'invalidBankNumber'
    ? new Map([['bankNoticeNumber', bankNumber]])
    : NO_PROBLEMS;
}
