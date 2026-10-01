'use client';

import { Label } from '@pintell/ui';
import { useId, type ReactNode } from 'react';

export interface FieldIds {
  id: string;
  /** The hint and error ids, for the control's `aria-describedby`. */
  describedBy: string | undefined;
}

/** A form control with its label, an optional hint and an error announced with the field. */
export function LabelledField({
  label,
  hint,
  error,
  children,
}: {
  label: string;
  hint?: string;
  error: string | undefined;
  children: (ids: FieldIds) => ReactNode;
}) {
  const id = useId();
  const hintId = useId();
  const errorId = useId();
  const parts = [hint === undefined ? null : hintId, error === undefined ? null : errorId].filter(
    (part) => part !== null,
  );
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id} className={error === undefined ? undefined : 'text-destructive'}>
        {label}
      </Label>
      {children({ id, describedBy: parts.length === 0 ? undefined : parts.join(' ') })}
      {hint === undefined ? null : (
        <p id={hintId} className="text-muted-foreground text-xs">
          {hint}
        </p>
      )}
      {error === undefined ? null : (
        <p id={errorId} className="text-destructive text-xs font-semibold">
          {error}
        </p>
      )}
    </div>
  );
}
