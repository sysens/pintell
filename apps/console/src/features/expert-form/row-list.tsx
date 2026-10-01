'use client';

import { Button, cn } from '@pintell/ui';
import { PlusIcon, Trash2Icon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';

import { useProblemText } from './form-field';
import type { DraftProblems, Problem, RowProblems } from './validate';

/** Replaces a list of rows from its latest state (rows may change between renders). */
export type RowsUpdate<T> = (update: (rows: T[]) => T[]) => void;

export interface RowSectionProps<T> {
  rows: readonly T[];
  onChange: RowsUpdate<T>;
  problems: DraftProblems;
}

const NO_ROW_PROBLEMS: RowProblems = { row: null, fields: {} };

/** The problems of one row, never undefined. */
export function rowProblemsOf(problems: DraftProblems, key: string): RowProblems {
  return problems.rows.get(key) ?? NO_ROW_PROBLEMS;
}

/**
 * A repeatable group of rows (experience, education, …): each row is a labelled group with
 * its own remove button and problem note; the add button appends an empty row.
 */
export function RowList<T extends { key: string }>({
  rows,
  onChange,
  problems,
  listProblem,
  create,
  labels,
  renderRow,
}: RowSectionProps<T> & {
  /** A problem of the whole list (too many rows). */
  listProblem: Problem | undefined;
  create: () => T;
  labels: { add: string; empty: string; row: (index: number) => string };
  renderRow: (row: T, set: (change: Partial<T>) => void, rowProblems: RowProblems) => ReactNode;
}) {
  const t = useTranslations('consoleExpertForm.row');
  const problemText = useProblemText();

  return (
    <div className="flex flex-col gap-3">
      {rows.length === 0 ? <p className="text-muted-foreground text-sm">{labels.empty}</p> : null}
      {rows.map((row, index) => {
        const label = labels.row(index + 1);
        const rowProblems = rowProblemsOf(problems, row.key);
        const set = (change: Partial<T>) => {
          onChange((current) =>
            current.map((item) => (item.key === row.key ? { ...item, ...change } : item)),
          );
        };
        return (
          <div
            key={row.key}
            role="group"
            aria-label={label}
            className={cn(
              'bg-muted/30 rounded-md border p-3',
              rowProblems.row !== null && 'border-destructive',
            )}
          >
            <div className="mb-2 flex items-center justify-between gap-2">
              <span className="text-muted-foreground text-xs font-semibold tracking-wide uppercase">
                {label}
              </span>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                className="text-muted-foreground hover:text-destructive size-7"
                aria-label={t('remove', { label })}
                title={t('remove', { label })}
                onClick={() => {
                  onChange((current) => current.filter((item) => item.key !== row.key));
                }}
              >
                <Trash2Icon aria-hidden="true" />
              </Button>
            </div>
            {renderRow(row, set, rowProblems)}
            {rowProblems.row === null ? null : (
              <p className="text-destructive mt-2 text-xs">{problemText(rowProblems.row)}</p>
            )}
          </div>
        );
      })}
      {listProblem === undefined ? null : (
        <p className="text-destructive text-xs">{problemText(listProblem)}</p>
      )}
      <div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => {
            onChange((current) => [...current, create()]);
          }}
        >
          <PlusIcon aria-hidden="true" />
          {labels.add}
        </Button>
      </div>
    </div>
  );
}
