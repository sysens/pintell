'use client';

import {
  cn,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@pintell/ui';
import { useTranslations } from 'next-intl';
import { useCallback, useId, type ReactNode } from 'react';

import type { Problem } from './validate';

/** What a field hands its control: ids for labelling and description, and the error state. */
export interface FieldControl {
  id: string;
  labelId: string;
  describedBy: string | undefined;
  invalid: boolean;
}

/** The message for a problem, in the interface language. */
export function useProblemText(): (problem: Problem) => string {
  const t = useTranslations('consoleExpertForm.problem');
  return useCallback(
    (problem: Problem) => {
      switch (problem.code) {
        case 'tooLong':
          return t('tooLong', { max: problem.max });
        case 'tooMany':
          return t('tooMany', { max: problem.max });
        case 'required':
        case 'invalidUrl':
        case 'invalidDate':
        case 'dateOrder':
        case 'duplicateLanguage':
        case 'incompleteExperience':
        case 'invalid':
          return t(problem.code);
      }
    },
    [t],
  );
}

/**
 * A labelled form field: label, control, the problem in red under it, then the hint.
 * Composite controls (pickers, the editor) use `labelId`; plain inputs use `id`.
 * A form with its own problem vocabulary (the notice form) passes `message` instead.
 */
export function Field({
  label,
  required = false,
  hint,
  problem,
  message: givenMessage,
  className,
  children,
}: {
  label: string;
  required?: boolean;
  hint?: string;
  problem?: Problem | null;
  /** The problem already in words; wins over `problem`. */
  message?: string | null;
  className?: string;
  children: (control: FieldControl) => ReactNode;
}) {
  const problemText = useProblemText();
  const id = useId();
  const labelId = `${id}-label`;
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const message =
    givenMessage ?? (problem === undefined || problem === null ? null : problemText(problem));
  const described = [message === null ? null : errorId, hint === undefined ? null : hintId]
    .filter((part) => part !== null)
    .join(' ');

  return (
    <div className={cn('flex min-w-0 flex-col gap-1.5', className)}>
      <Label id={labelId} htmlFor={id}>
        {label}
        {required ? (
          <span aria-hidden="true" className="text-destructive">
            *
          </span>
        ) : null}
      </Label>
      {children({
        id,
        labelId,
        describedBy: described === '' ? undefined : described,
        invalid: message !== null,
      })}
      {message === null ? null : (
        <p id={errorId} className="text-destructive text-xs">
          {message}
        </p>
      )}
      {hint === undefined ? null : (
        <p id={hintId} className="text-muted-foreground text-xs">
          {hint}
        </p>
      )}
    </div>
  );
}

/** Radix Select reserves the empty string, so "not specified" has its own value. */
const NONE = '__none';

/** A select over enum values with a "not specified" choice that maps to null. */
export function OptionalSelect<V extends string>({
  control,
  value,
  options,
  onChange,
}: {
  control: FieldControl;
  value: V | null;
  options: readonly { value: V; label: string }[];
  onChange: (value: V | null) => void;
}) {
  const t = useTranslations('consoleExpertForm.field');
  return (
    <Select
      value={value ?? NONE}
      onValueChange={(next) => {
        onChange(options.find((option) => option.value === next)?.value ?? null);
      }}
    >
      <SelectTrigger
        id={control.id}
        aria-describedby={control.describedBy}
        aria-invalid={control.invalid || undefined}
        className="w-full"
      >
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={NONE}>{t('notSpecified')}</SelectItem>
        {options.map((option) => (
          <SelectItem key={option.value} value={option.value}>
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
