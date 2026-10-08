'use client';

import { SelectField } from '@pintell/ui';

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
      <SelectField
        id={id}
        value={value ?? ''}
        onValueChange={(next) => {
          onChange(options.find((option) => option.value === next)?.value ?? null);
        }}
        options={options}
        emptyLabel={anyLabel}
        className="max-sm:data-[size=md]:h-11"
      />
    </div>
  );
}
