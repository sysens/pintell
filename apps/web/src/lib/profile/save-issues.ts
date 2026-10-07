import { isApiRequestError } from '@pintell/api-client';

/** Why the API refused a saved field (M3 quality rules); anything else is `other`. */
export const SAVE_ISSUE_CODES = [
  'unknown_code',
  'unknown_evidence',
  'duplicate_contract',
  'wrong_type',
] as const;
export type SaveIssueCode = (typeof SAVE_ISSUE_CODES)[number] | 'other';

export type SaveIssueTarget =
  | { kind: 'scalar'; key: string }
  | { kind: 'evidence'; key: string }
  | { kind: 'record'; entity: string; index: number; key: string };

/** The form input a refused field belongs to. */
export type SaveIssuePath =
  | `scalars.${string}.value`
  | `evidence.${string}.value`
  | `collections.${string}.rows.${number}.${string}.value`;

export interface SaveIssue {
  target: SaveIssueTarget;
  path: SaveIssuePath;
  code: SaveIssueCode;
}

function issueCode(code: string): SaveIssueCode {
  return SAVE_ISSUE_CODES.find((known) => known === code) ?? 'other';
}

function targetOf(path: string): SaveIssueTarget | null {
  const parts = path.split('.');
  const [root, first, second, third] = parts;
  if (parts.length === 2 && first !== undefined && first !== '') {
    if (root === 'scalars') {
      return { kind: 'scalar', key: first };
    }
    if (root === 'evidence') {
      return { kind: 'evidence', key: first };
    }
  }
  if (
    parts.length === 4 &&
    root === 'collections' &&
    first !== undefined &&
    second !== undefined &&
    /^\d+$/.test(second) &&
    third !== undefined &&
    third !== ''
  ) {
    return { kind: 'record', entity: first, index: Number(second), key: third };
  }
  return null;
}

function pathOf(target: SaveIssueTarget): SaveIssuePath {
  switch (target.kind) {
    case 'scalar':
      return `scalars.${target.key}.value`;
    case 'evidence':
      return `evidence.${target.key}.value`;
    case 'record':
      return `collections.${target.entity}.rows.${target.index}.${target.key}.value`;
  }
}

/**
 * The fields a refused save names (`422` with `fields[].path` such as
 * `collections.contracts.0.firm_role`), each mapped to the form input that
 * holds it. Record indices are the form's own: the editor sends its rows in
 * order, so the n-th saved record is the n-th row. Paths outside the
 * capability (the name, the kind) are left to the general message.
 */
export function saveIssues(error: Error): SaveIssue[] {
  if (!isApiRequestError(error)) {
    return [];
  }
  return error.fields.flatMap((field) => {
    const target = targetOf(field.path.replace(/^capability\./, ''));
    return target === null ? [] : [{ target, path: pathOf(target), code: issueCode(field.code) }];
  });
}
