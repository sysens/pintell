'use client';

import { cn, Input, Textarea } from '@pintell/ui';
import { useTranslations } from 'next-intl';
import { useCallback, type ComponentProps } from 'react';

import { Field } from '@/features/expert-form/form-field';

import type { DraftTextKey, NoticeDraft } from './draft';
import type { DraftProblems, Problem } from './validate';

/** The message for a problem, in the interface language. */
export function useNoticeProblemText(): (problem: Problem) => string {
  const t = useTranslations('consoleNoticeForm.problem');
  return useCallback(
    (problem: Problem) => {
      switch (problem.code) {
        case 'tooLong':
        case 'tooMany':
        case 'tooLarge':
        case 'notBelow':
          return t(problem.code, { max: problem.max });
        case 'tooShort':
        case 'tooSmall':
          return t(problem.code, { min: problem.min });
        case 'required':
        case 'invalid':
        case 'invalidUrl':
        case 'invalidDate':
        case 'invalidNumber':
        case 'wholeNumber':
        case 'invalidTime':
        case 'invalidTimeZone':
        case 'invalidCurrency':
        case 'invalidId':
        case 'invalidBankNumber':
        case 'amountWithCurrency':
        case 'deadlineNeedsDate':
        case 'funderOnlyOther':
        case 'bankNumberNeedsBank':
        case 'consultingOnly':
          return t(problem.code);
      }
    },
    [t],
  );
}

/** The expert form's labelled field, speaking the notice form's problems. */
export function NoticeField({
  problem,
  ...props
}: Omit<ComponentProps<typeof Field>, 'problem' | 'message'> & { problem?: Problem | undefined }) {
  const problemText = useNoticeProblemText();
  return <Field {...props} message={problem === undefined ? null : problemText(problem)} />;
}

/** A problem of a whole list of rows (too many), shown under the list. */
export function ListProblem({ problem }: { problem: Problem | undefined }) {
  const problemText = useNoticeProblemText();
  return problem === undefined ? null : (
    <p className="text-destructive text-xs">{problemText(problem)}</p>
  );
}

/** What every section receives: the draft, a way to change it, and its visible problems. */
export interface FormBinding {
  draft: NoticeDraft;
  patch: (change: Partial<NoticeDraft>) => void;
  /** A change computed from the latest draft (rows may change between renders). */
  update: (change: (current: NoticeDraft) => Partial<NoticeDraft>) => void;
  problems: DraftProblems;
}

/** Value, change handler and problem of a text field of the draft (`path`: its contract path). */
export function bindText(form: FormBinding, name: DraftTextKey, path: string = name) {
  return {
    value: form.draft[name],
    onChange: (value: string) => {
      const change: Partial<NoticeDraft> = {};
      change[name] = value;
      form.patch(change);
    },
    problem: form.problems.get(path),
  };
}

export type TextKind =
  'text' | 'date' | 'time' | 'number' | 'url' | 'email' | 'tel' | 'area' | 'lines';

const INPUT_TYPES: Readonly<Record<Exclude<TextKind, 'area' | 'lines'>, string>> = {
  text: 'text',
  date: 'date',
  time: 'time',
  // Typed as text: `type="number"` drops what it cannot read, so a typo would vanish.
  number: 'text',
  url: 'url',
  email: 'email',
  tel: 'tel',
};

export interface TextFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  problem?: Problem | undefined;
  kind?: TextKind;
  required?: boolean;
  hint?: string | undefined;
  maxLength?: number;
  rows?: number;
  className?: string;
  disabled?: boolean;
  /** A `<datalist>` id offering suggestions. */
  list?: string;
  mono?: boolean;
}

/** A labelled text control; `lines` is a list typed one entry per line. */
export function TextField({
  label,
  value,
  onChange,
  problem,
  kind = 'text',
  required = false,
  hint,
  maxLength,
  rows,
  className,
  disabled = false,
  list,
  mono = false,
}: TextFieldProps) {
  const t = useTranslations('consoleNoticeForm.hint');
  return (
    <NoticeField
      label={label}
      required={required}
      hint={hint ?? (kind === 'lines' ? t('lines') : undefined)}
      problem={problem}
      className={className}
    >
      {(control) =>
        kind === 'area' || kind === 'lines' ? (
          <Textarea
            id={control.id}
            value={value}
            rows={rows ?? 3}
            maxLength={maxLength}
            disabled={disabled}
            aria-required={required || undefined}
            aria-describedby={control.describedBy}
            aria-invalid={control.invalid || undefined}
            onChange={(event) => {
              onChange(event.target.value);
            }}
          />
        ) : (
          <Input
            id={control.id}
            type={INPUT_TYPES[kind]}
            inputMode={kind === 'number' ? 'decimal' : undefined}
            value={value}
            maxLength={maxLength}
            disabled={disabled}
            list={list}
            autoComplete="off"
            className={cn(mono && 'font-mono', kind === 'number' && 'tabular-nums')}
            aria-required={required || undefined}
            aria-describedby={control.describedBy}
            aria-invalid={control.invalid || undefined}
            onChange={(event) => {
              onChange(event.target.value);
            }}
          />
        )
      }
    </NoticeField>
  );
}
