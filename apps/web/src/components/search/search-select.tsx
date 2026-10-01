'use client';

import { NativeSelect } from '@/components/market/native-select';

export interface SearchSelectProps<Value extends string> {
  label: string;
  /** The "no filter" option's text. */
  anyLabel: string;
  value: Value | null;
  options: readonly { value: Value; label: string }[];
  onChange: (value: Value | null) => void;
  id: string;
}

/** One filter of the search form, with its label above; the empty choice means "not filtered". */
export function SearchSelect<Value extends string>({
  label,
  anyLabel,
  value,
  options,
  onChange,
  id,
}: SearchSelectProps<Value>) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <label htmlFor={id} className="text-muted-foreground text-xs font-medium">
        {label}
      </label>
      <NativeSelect
        id={id}
        wrapperClassName="w-full"
        value={value ?? ''}
        onChange={(event) => {
          onChange(options.find((option) => option.value === event.target.value)?.value ?? null);
        }}
        className="h-11 sm:h-9"
      >
        <option value="">{anyLabel}</option>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </NativeSelect>
    </div>
  );
}
