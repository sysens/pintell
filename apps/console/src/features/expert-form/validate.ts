import type { SaveExpertInput } from '@pintell/api-client';
import { expertInputSchema } from '@pintell/contracts';
import type { z } from 'zod';

import { ROW_SECTIONS, type ExpertDraft, type RowSection } from './draft';
import { prepareDraft, toRequestBody } from './to-body';

/** Why a value cannot be saved; rendered next to its field by `useProblemText`. */
export type Problem =
  | { code: 'required' }
  | { code: 'tooLong'; max: number }
  | { code: 'tooMany'; max: number }
  | { code: 'invalidUrl' }
  | { code: 'invalidDate' }
  | { code: 'dateOrder' }
  | { code: 'duplicateLanguage' }
  | { code: 'incompleteExperience' }
  | { code: 'invalid' };

const TOP_FIELDS = [
  'fullName',
  'categoryId',
  'photoKey',
  'briefInfo',
  'about',
  'contactInfo',
  'linkedinUrl',
  'jobIds',
  'skillIds',
  ...ROW_SECTIONS,
] as const;
export type TopField = (typeof TOP_FIELDS)[number];

/** Problems of one row: the row as a whole, and its fields by their contract names. */
export interface RowProblems {
  row: Problem | null;
  fields: Partial<Record<string, Problem>>;
}

export interface DraftProblems {
  fields: Partial<Record<TopField, Problem>>;
  rows: ReadonlyMap<string, RowProblems>;
  /** A refusal the form cannot point at a field (not expected with the current contract). */
  other: Problem | null;
}

export type DraftCheck =
  { ok: true; body: SaveExpertInput } | { ok: false; problems: DraftProblems };

export const NO_PROBLEMS: DraftProblems = { fields: {}, rows: new Map(), other: null };

const isRowSection = (value: PropertyKey | undefined): value is RowSection =>
  ROW_SECTIONS.some((section) => section === value);
const isTopField = (value: PropertyKey | undefined): value is TopField =>
  TOP_FIELDS.some((field) => field === value);

/** Translates a contract issue into what the operator is told. */
function problemOf(issue: z.core.$ZodIssue): Problem {
  if (issue.code === 'too_big') {
    const max = Number(issue.maximum);
    return issue.origin === 'array' ? { code: 'tooMany', max } : { code: 'tooLong', max };
  }
  if (issue.code === 'too_small' || issue.code === 'invalid_type') {
    return { code: 'required' };
  }
  if (issue.code === 'invalid_format') {
    if (issue.format === 'url') {
      return { code: 'invalidUrl' };
    }
    return issue.format === 'date' ? { code: 'invalidDate' } : { code: 'invalid' };
  }
  // The only refinement on the expert input is the date order of a row.
  return issue.code === 'custom' ? { code: 'dateOrder' } : { code: 'invalid' };
}

/**
 * Checks the draft with the contract's own `expertInputSchema` (plus the two row rules the
 * legacy form enforced) and returns either the request body or every problem, placed on
 * the field or row it belongs to.
 */
export function checkDraft(draft: ExpertDraft): DraftCheck {
  const { candidate, rowKeys } = prepareDraft(draft);
  const fields: Partial<Record<TopField, Problem>> = {};
  const rows = new Map<string, RowProblems>();
  let other: Problem | null = null;

  const rowOf = (section: RowSection, index: number): RowProblems | null => {
    const key = rowKeys[section][index];
    if (key === undefined) {
      return null;
    }
    const existing = rows.get(key);
    if (existing !== undefined) {
      return existing;
    }
    const created: RowProblems = { row: null, fields: {} };
    rows.set(key, created);
    return created;
  };

  candidate.experiences.forEach((row, index) => {
    if (row.companyId === null && row.jobTitleId === null && row.informationHtml === null) {
      const target = rowOf('experiences', index);
      if (target !== null) {
        target.row = { code: 'incompleteExperience' };
      }
    }
  });

  const listed = new Set<string>();
  candidate.languages.forEach((row, index) => {
    if (row.languageId === null) {
      return;
    }
    if (listed.has(row.languageId)) {
      const target = rowOf('languages', index);
      if (target !== null) {
        target.fields.languageId = { code: 'duplicateLanguage' };
      }
      return;
    }
    listed.add(row.languageId);
  });

  const parsed = expertInputSchema.safeParse(candidate);
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      const problem = problemOf(issue);
      const [head, index, field] = issue.path;
      if (isRowSection(head) && typeof index === 'number') {
        const target = rowOf(head, index);
        if (target === null) {
          continue;
        }
        if (typeof field === 'string') {
          target.fields[field] ??= problem;
        } else {
          target.row ??= problem;
        }
      } else if (isTopField(head)) {
        fields[head] ??= problem;
      } else {
        other ??= problem;
      }
    }
  }

  if (parsed.success && rows.size === 0) {
    return { ok: true, body: toRequestBody(parsed.data) };
  }
  return { ok: false, problems: { fields, rows, other } };
}

/**
 * What the form shows. Before the first save attempt only a date order mistake is shown
 * (it is certain as soon as both dates are typed); after it, everything.
 */
export function visibleProblems(check: DraftCheck, submitted: boolean): DraftProblems {
  if (check.ok) {
    return NO_PROBLEMS;
  }
  if (submitted) {
    return check.problems;
  }
  const rows = new Map<string, RowProblems>();
  for (const [key, problems] of check.problems.rows) {
    const dated = Object.entries(problems.fields).filter(
      ([, problem]) => problem?.code === 'dateOrder',
    );
    if (dated.length > 0) {
      rows.set(key, { row: null, fields: Object.fromEntries(dated) });
    }
  }
  return { fields: {}, rows, other: null };
}
