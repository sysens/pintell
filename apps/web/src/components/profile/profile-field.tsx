'use client';

import type { ProfileFieldKind, ProfilePriority, ProfileVocabularyName } from '@pintell/contracts';
import { Input, Textarea } from '@pintell/ui';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { useController, useFormContext } from 'react-hook-form';

import { NativeSelect } from '@/components/market/native-select';
import type { CapabilityFormValues } from '@/lib/profile/form';

import { CURRENCIES } from './currencies';
import { CodesControl, EvidenceControl } from './field-controls';
import { PriorityBadge } from './priority-badge';
import type { FieldOption } from './use-profile-labels';

export type FieldBase =
  `scalars.${string}` | `evidence.${string}` | `collections.${string}.rows.${number}.${string}`;

/** Messages of `webProfile.field.issue`: the form's own checks and the API's refusals. */
const ISSUES = [
  'amount',
  'currency',
  'number',
  'year',
  'flag',
  'date',
  'code',
  'unknown_code',
  'unknown_evidence',
  'duplicate_contract',
  'wrong_type',
] as const;
type Issue = (typeof ISSUES)[number];

function issueOf(message: string): Issue | null {
  return ISSUES.find((issue) => issue === message) ?? null;
}

export interface ProfileFieldProps {
  base: FieldBase;
  kind: ProfileFieldKind;
  id: string;
  label: string;
  /** What exactly to declare, when the label alone could be read two ways. */
  hint?: string | undefined;
  /** A closed list of answers (a degree, one code of a vocabulary), offered as a choice. */
  options?: readonly FieldOption[] | undefined;
  /** The vocabulary of a `codes` field. */
  vocabulary?: ProfileVocabularyName | undefined;
  priority?: ProfilePriority | undefined;
  disabled: boolean;
  /** Shown under the input: the documents behind a single value. */
  children?: ReactNode;
}

/**
 * One declared value, by kind: an amount with its currency, a number, a year,
 * a date, text, a list (one entry per line), one or several codes of a
 * vocabulary, evidence documents, or a three-state flag (not declared / yes /
 * no) that never defaults to "no" — an unanswered flag is a question, not a
 * denial. A choice also starts unanswered.
 */
export function ProfileField({
  base,
  kind,
  id,
  label,
  hint,
  options,
  vocabulary,
  priority,
  disabled,
  children,
}: ProfileFieldProps) {
  const t = useTranslations('webProfile.field');
  const errors = useTranslations('errors.field');
  const common = useTranslations('common.boolean');
  const { control } = useFormContext<CapabilityFormValues>();
  const value = useController({ control, name: `${base}.value` });
  const currency = useController({ control, name: `${base}.currency` });
  const valueError = value.fieldState.error?.message;
  const currencyError = currency.fieldState.error?.message;
  const labelId = `${id}-label`;
  const errorId = `${id}-error`;
  const hintId = `${id}-hint`;
  const error = valueError ?? currencyError;
  const describedBy =
    [hint === undefined ? null : hintId, error === undefined ? null : errorId]
      .filter((part) => part !== null)
      .join(' ') || undefined;
  const invalid = valueError !== undefined;
  const group = kind === 'codes' || kind === 'evidence';
  const declared =
    value.field.value.trim() !== '' && (kind !== 'money' || currency.field.value !== '');
  const issue = error === undefined ? null : issueOf(error);

  const renderControl = (): ReactNode => {
    const shared = {
      id,
      disabled,
      'aria-invalid': invalid,
      'aria-describedby': describedBy,
    };
    if (options !== undefined) {
      return (
        <NativeSelect wrapperClassName="w-full" {...value.field} {...shared}>
          <option value="">{common('unanswered')}</option>
          {value.field.value === '' ||
          options.some((option) => option.value === value.field.value) ? null : (
            <option value={value.field.value}>{value.field.value}</option>
          )}
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </NativeSelect>
      );
    }
    const list = {
      id,
      labelledBy: labelId,
      describedBy,
      value: value.field.value,
      onChange: value.field.onChange,
      disabled,
      invalid,
    };
    switch (kind) {
      case 'boolean':
        return (
          <NativeSelect wrapperClassName="w-full" {...value.field} {...shared}>
            <option value="">{common('unanswered')}</option>
            <option value="yes">{common('yes')}</option>
            <option value="no">{common('no')}</option>
          </NativeSelect>
        );
      case 'money':
        return (
          <div className="flex gap-2">
            <Input
              {...value.field}
              {...shared}
              inputMode="decimal"
              placeholder={t('amountPlaceholder')}
              className="min-w-0 flex-1"
            />
            <NativeSelect
              wrapperClassName="w-28 shrink-0"
              {...currency.field}
              aria-label={t('currency', { field: label })}
              disabled={disabled}
              aria-invalid={currencyError !== undefined}
            >
              <option value="">{t('currencyPlaceholder')}</option>
              {[
                ...new Set([
                  ...(currency.field.value === '' ? [] : [currency.field.value]),
                  ...CURRENCIES,
                ]),
              ].map((code) => (
                <option key={code} value={code}>
                  {code}
                </option>
              ))}
            </NativeSelect>
          </div>
        );
      case 'codes':
        return vocabulary === undefined ? (
          <Textarea {...value.field} {...shared} rows={3} />
        ) : (
          <CodesControl {...list} vocabulary={vocabulary} />
        );
      case 'evidence':
        return <EvidenceControl {...list} />;
      case 'texts':
        return <Textarea {...value.field} {...shared} rows={3} placeholder={t('listHint')} />;
      case 'date':
        return <Input {...value.field} {...shared} type="date" className="w-full sm:w-48" />;
      case 'text':
      case 'code':
        return <Input {...value.field} {...shared} maxLength={2000} />;
      case 'number':
      case 'year':
        return <Input {...value.field} {...shared} inputMode="numeric" maxLength={16} />;
    }
  };

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
        <span className="flex min-w-0 items-baseline gap-2">
          {group ? (
            <span id={labelId} className="text-foreground text-sm font-medium">
              {label}
            </span>
          ) : (
            <label id={labelId} htmlFor={id} className="text-foreground text-sm font-medium">
              {label}
            </label>
          )}
          {priority === undefined ? null : <PriorityBadge priority={priority} />}
        </span>
        {declared || kind === 'evidence' ? null : (
          <span className="text-muted-foreground text-xs">{t('notDeclared')}</span>
        )}
      </div>
      {hint === undefined ? null : (
        <p id={hintId} className="text-muted-foreground text-xs">
          {hint}
        </p>
      )}
      {renderControl()}
      {children}
      {error === undefined ? null : (
        <p id={errorId} className="text-destructive-foreground text-xs">
          {issue === null ? errors('custom') : t(`issue.${issue}`)}
        </p>
      )}
    </div>
  );
}
