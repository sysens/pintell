'use client';

import {
  Checkbox,
  cn,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@pintell/ui';
import { useTranslations } from 'next-intl';
import { useId } from 'react';

import { OptionalSelect, type FieldControl } from '@/features/expert-form/form-field';

import type { TriState } from './draft';

/** A select over enum values that always has one (no "not specified" choice). */
export function EnumSelect<V extends string>({
  control,
  value,
  options,
  onChange,
  disabled = false,
}: {
  control: FieldControl;
  value: V;
  options: readonly { value: V; label: string }[];
  onChange: (value: V) => void;
  disabled?: boolean;
}) {
  return (
    <Select
      value={value}
      disabled={disabled}
      onValueChange={(next) => {
        const option = options.find((item) => item.value === next);
        if (option !== undefined) {
          onChange(option.value);
        }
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
        {options.map((option) => (
          <SelectItem key={option.value} value={option.value}>
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

/** Yes, no, or not stated by the source. */
export function YesNoSelect({
  control,
  value,
  onChange,
}: {
  control: FieldControl;
  value: TriState;
  onChange: (value: TriState) => void;
}) {
  const t = useTranslations('consoleNoticeForm.option');
  return (
    <OptionalSelect
      control={control}
      value={value}
      options={[
        { value: 'yes', label: t('yes') },
        { value: 'no', label: t('no') },
      ]}
      onChange={onChange}
    />
  );
}

/** A checkbox with its label to the right. */
export function CheckField({
  label,
  checked,
  onChange,
  className,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  className?: string;
}) {
  const id = useId();
  return (
    <div className={cn('flex items-center gap-2', className)}>
      <Checkbox
        id={id}
        checked={checked}
        onCheckedChange={(next) => {
          onChange(next === true);
        }}
      />
      <Label htmlFor={id} className="font-normal">
        {label}
      </Label>
    </div>
  );
}
