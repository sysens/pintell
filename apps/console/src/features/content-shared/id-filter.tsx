'use client';

import { Input, Label } from '@pintell/ui';
import { useId, useState } from 'react';
import type { z } from 'zod';

/**
 * An id filter (notice id, project id). The value is checked with the contract schema
 * before it reaches the URL: an invalid id is explained next to the field instead of
 * silently dropped by the URL parser. Applies on Enter or when the field loses focus.
 */
export function IdFilter({
  label,
  placeholder,
  invalidMessage,
  schema,
  value,
  onChange,
}: {
  label: string;
  placeholder: string;
  invalidMessage: string;
  schema: z.ZodType<string>;
  value: string | undefined;
  onChange: (value: string | undefined) => void;
}) {
  const id = useId();
  const hintId = `${id}-hint`;
  const [text, setText] = useState(value ?? '');
  const [applied, setApplied] = useState(value);
  const [invalid, setInvalid] = useState(false);
  // The URL changed from outside (Clear filters, Back): show what it now says.
  if (value !== applied) {
    setApplied(value);
    setText(value ?? '');
    setInvalid(false);
  }

  const apply = () => {
    const trimmed = text.trim();
    if (trimmed === '') {
      setInvalid(false);
      if (value !== undefined) {
        onChange(undefined);
      }
      return;
    }
    const parsed = schema.safeParse(trimmed);
    if (!parsed.success) {
      setInvalid(true);
      return;
    }
    setInvalid(false);
    if (parsed.data !== value) {
      onChange(parsed.data);
    }
  };

  return (
    <form
      className="flex flex-col gap-1.5"
      onSubmit={(event) => {
        event.preventDefault();
        apply();
      }}
    >
      <Label htmlFor={id} className="text-xs">
        {label}
      </Label>
      <Input
        id={id}
        value={text}
        maxLength={64}
        placeholder={placeholder}
        autoComplete="off"
        spellCheck={false}
        aria-invalid={invalid}
        aria-describedby={invalid ? hintId : undefined}
        className="h-8 w-44 font-mono text-xs"
        onChange={(event) => {
          setText(event.target.value);
          setInvalid(false);
        }}
        onBlur={apply}
      />
      {invalid ? (
        <p id={hintId} role="alert" className="text-destructive text-xs">
          {invalidMessage}
        </p>
      ) : null}
    </form>
  );
}
