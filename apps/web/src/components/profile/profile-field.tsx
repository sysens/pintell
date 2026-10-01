'use client';

import type { ProfileFieldKind } from '@pintell/contracts';
import { Input } from '@pintell/ui';
import { useTranslations } from 'next-intl';
import { useController, useFormContext } from 'react-hook-form';

import { NativeSelect } from '@/components/market/native-select';
import type { ProfileFormValues } from '@/lib/profile/form';

import type { FieldOption } from './use-profile-labels';

/** ISO 4217 codes offered in money inputs: the banks' lending currencies and the region's own. */
export const CURRENCIES = [
  'USD',
  'EUR',
  'GBP',
  'JPY',
  'CNY',
  'CHF',
  'UZS',
  'KZT',
  'KGS',
  'TJS',
  'TMT',
  'AZN',
  'GEL',
  'AMD',
  'RUB',
  'TRY',
  'AED',
  'INR',
  'PKR',
  'MNT',
] as const;

export type FieldBase = `scalars.${string}` | `collections.${string}.rows.${number}.${string}`;

export interface ProfileFieldProps {
  base: FieldBase;
  kind: ProfileFieldKind;
  id: string;
  label: string;
  /** What exactly to declare, when the label alone could be read two ways. */
  hint?: string;
  /** A closed list of answers (a degree, a language level), offered as a choice. */
  options?: readonly FieldOption[] | undefined;
  disabled: boolean;
}

/**
 * One declared value, by kind: an amount with its currency, a number, a
 * year, text, or a three-state flag (not declared / yes / no) that never
 * defaults to "no" — an unanswered flag is a question, not a denial. A field
 * with a closed list of answers is a choice that also starts unanswered.
 */
export function ProfileField({
  base,
  kind,
  id,
  label,
  hint,
  options,
  disabled,
}: ProfileFieldProps) {
  const t = useTranslations('webProfile.field');
  const common = useTranslations('common.boolean');
  const { control } = useFormContext<ProfileFormValues>();
  const value = useController({ control, name: `${base}.value` });
  const currency = useController({ control, name: `${base}.currency` });
  const valueError = value.fieldState.error?.message;
  const currencyError = currency.fieldState.error?.message;
  const errorId = `${id}-error`;
  const hintId = `${id}-hint`;
  const error = valueError ?? currencyError;
  const describedBy =
    [hint === undefined ? null : hintId, error === undefined ? null : errorId]
      .filter((part) => part !== null)
      .join(' ') || undefined;

  const declared =
    value.field.value.trim() !== '' && (kind !== 'money' || currency.field.value !== '');
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
        <label htmlFor={id} className="text-foreground text-sm font-medium">
          {label}
        </label>
        {declared ? null : (
          <span className="text-muted-foreground text-xs">{t('notDeclared')}</span>
        )}
      </div>
      {hint === undefined ? null : (
        <p id={hintId} className="text-muted-foreground text-xs">
          {hint}
        </p>
      )}
      {options !== undefined ? (
        <NativeSelect
          wrapperClassName="w-full"
          id={id}
          {...value.field}
          disabled={disabled}
          aria-invalid={valueError !== undefined}
          aria-describedby={describedBy}
        >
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
      ) : kind === 'boolean' ? (
        <NativeSelect
          wrapperClassName="w-full"
          id={id}
          {...value.field}
          disabled={disabled}
          aria-invalid={valueError !== undefined}
          aria-describedby={describedBy}
        >
          <option value="">{common('unanswered')}</option>
          <option value="yes">{common('yes')}</option>
          <option value="no">{common('no')}</option>
        </NativeSelect>
      ) : kind === 'money' ? (
        <div className="flex gap-2">
          <Input
            id={id}
            {...value.field}
            inputMode="decimal"
            disabled={disabled}
            placeholder={t('amountPlaceholder')}
            aria-invalid={valueError !== undefined}
            aria-describedby={describedBy}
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
      ) : (
        <Input
          id={id}
          {...value.field}
          inputMode={kind === 'text' ? undefined : 'numeric'}
          maxLength={kind === 'text' ? 2000 : 16}
          disabled={disabled}
          aria-invalid={valueError !== undefined}
          aria-describedby={describedBy}
        />
      )}
      {error === undefined ? null : (
        <p id={errorId} className="text-destructive-foreground text-xs">
          {t(
            `issue.${error === 'amount' || error === 'currency' || error === 'number' || error === 'year' ? error : 'flag'}`,
          )}
        </p>
      )}
    </div>
  );
}
