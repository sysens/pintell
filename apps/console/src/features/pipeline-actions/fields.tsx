'use client';

import {
  Checkbox,
  cn,
  Input,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Textarea,
} from '@pintell/ui';
import { useId, type ReactNode } from 'react';

/** One trigger and its options, separated from the next by a rule. */
export function ActionGroup({
  heading,
  description,
  children,
}: {
  heading: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <section className="flex flex-col gap-2.5 border-b pb-4 last:border-b-0 last:pb-0">
      <h3 className="text-heading text-sm font-bold">{heading}</h3>
      {description ? <p className="text-muted-foreground text-xs">{description}</p> : null}
      {children}
    </section>
  );
}

/** A row of fields that wraps on narrow screens. */
export function FieldRow({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap items-start gap-3">{children}</div>;
}

export function CheckOption({
  checked,
  onChange,
  disabled = false,
  children,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <div className="flex items-center gap-2">
      <Checkbox
        id={id}
        checked={checked}
        disabled={disabled}
        onCheckedChange={(state) => {
          onChange(state === true);
        }}
      />
      <Label htmlFor={id} className="text-sm font-normal">
        {children}
      </Label>
    </div>
  );
}

interface TextFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  /** Shown under the field; replaced by `error` when the value is refused. */
  hint?: string;
  error?: string | null;
  numeric?: boolean;
  mono?: boolean;
  className?: string;
}

/** A labelled text input; `numeric` asks for a whole number (validated by the caller). */
export function TextField({
  label,
  value,
  onChange,
  placeholder,
  hint,
  error = null,
  numeric = false,
  mono = false,
  className,
}: TextFieldProps) {
  const id = useId();
  const hintId = useId();
  const message = error ?? hint;
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id} className="text-xs">
        {label}
      </Label>
      <Input
        id={id}
        value={value}
        placeholder={placeholder}
        autoComplete="off"
        spellCheck={false}
        inputMode={numeric ? 'numeric' : undefined}
        aria-invalid={error !== null}
        aria-describedby={message === undefined ? undefined : hintId}
        className={cn(
          'h-8 text-sm',
          numeric ? 'w-28 tabular-nums' : 'w-48',
          mono && 'font-mono text-xs',
          className,
        )}
        onChange={(event) => {
          onChange(event.target.value);
        }}
      />
      {message === undefined ? null : (
        <p
          id={hintId}
          className={cn('text-xs', error === null ? 'text-muted-foreground' : 'text-destructive')}
        >
          {message}
        </p>
      )}
    </div>
  );
}

/** A labelled multi-line input (notice ids, one per line). */
export function TextAreaField({
  label,
  value,
  onChange,
  placeholder,
  error = null,
}: Omit<TextFieldProps, 'numeric' | 'mono' | 'hint' | 'className'>) {
  const id = useId();
  const errorId = useId();
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id} className="text-xs">
        {label}
      </Label>
      <Textarea
        id={id}
        value={value}
        rows={3}
        placeholder={placeholder}
        spellCheck={false}
        aria-invalid={error !== null}
        aria-describedby={error === null ? undefined : errorId}
        className="w-full max-w-md font-mono text-xs"
        onChange={(event) => {
          onChange(event.target.value);
        }}
      />
      {error === null ? null : (
        <p id={errorId} className="text-destructive text-xs">
          {error}
        </p>
      )}
    </div>
  );
}

/** A labelled single choice among a fixed set of values. */
export function ChoiceField<V extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: V;
  options: readonly { value: V; label: string }[];
  onChange: (value: V) => void;
}) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id} className="text-xs">
        {label}
      </Label>
      <Select
        value={value}
        onValueChange={(next) => {
          const option = options.find((candidate) => candidate.value === next);
          if (option !== undefined) {
            onChange(option.value);
          }
        }}
      >
        <SelectTrigger id={id} size="sm" className="min-w-40">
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
    </div>
  );
}
