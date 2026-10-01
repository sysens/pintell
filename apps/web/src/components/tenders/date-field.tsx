'use client';

import { Input, Label } from '@pintell/ui';

/** A labelled native date input of the advanced panel, read from the form on "Search". */
export function DateField({
  id,
  name,
  label,
  defaultValue,
  describedBy,
}: {
  id: string;
  name: string;
  label: string;
  defaultValue: string | undefined;
  describedBy: string | undefined;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        name={name}
        type="date"
        defaultValue={defaultValue}
        aria-describedby={describedBy}
        className="h-10 max-sm:h-11"
      />
    </div>
  );
}
