'use client';

import { useState, type ReactNode } from 'react';

import { cn } from '../lib/cn.js';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../ui/select.js';

/** Radix Select reserves the empty string, so a listed "none of these" choice has its own value. */
const EMPTY = '__empty';

export interface SelectFieldOption {
  value: string;
  label: ReactNode;
}

export interface SelectFieldProps {
  id?: string | undefined;
  /**
   * Submitted with a plain form under this name, as the chosen value; nothing
   * chosen (and the empty choice) is submitted as an empty string.
   */
  name?: string | undefined;
  /** The chosen value, when the parent keeps it; "" is nothing chosen. */
  value?: string | undefined;
  /** The starting value when the field keeps its own. */
  defaultValue?: string | undefined;
  onValueChange?: ((value: string) => void) | undefined;
  onBlur?: (() => void) | undefined;
  options: readonly SelectFieldOption[];
  /**
   * Makes "nothing chosen" a choice of its own, listed first under this text
   * ("Any", "Not answered"). Without it the empty value is only the state
   * before a choice, shown as the placeholder.
   */
  emptyLabel?: ReactNode;
  placeholder?: ReactNode;
  /** A value that is not among the options (stored under an older list) stays choosable. */
  keepUnlisted?: boolean | undefined;
  disabled?: boolean | undefined;
  required?: boolean | undefined;
  invalid?: boolean | undefined;
  size?: 'sm' | 'md' | 'lg' | undefined;
  /** Classes of the trigger, which is as wide as its container unless told otherwise. */
  className?: string | undefined;
  'aria-label'?: string | undefined;
  'aria-labelledby'?: string | undefined;
  'aria-describedby'?: string | undefined;
}

/**
 * The design system's Select for a form field: options as data, the empty
 * choice handled (Radix cannot hold an empty item), controlled or uncontrolled,
 * and, with `name`, a value a plain form submits. Replaces the browser's own
 * `<select>`, whose open list cannot follow the theme.
 */
export function SelectField({
  id,
  name,
  value,
  defaultValue,
  onValueChange,
  onBlur,
  options,
  emptyLabel,
  placeholder,
  keepUnlisted = false,
  disabled,
  required,
  invalid,
  size = 'md',
  className,
  'aria-label': ariaLabel,
  'aria-labelledby': ariaLabelledBy,
  'aria-describedby': ariaDescribedBy,
}: SelectFieldProps) {
  const [own, setOwn] = useState(defaultValue ?? '');
  const current = value ?? own;
  const listed = options.some((option) => option.value === current);
  const offered =
    keepUnlisted && current !== '' && !listed
      ? [{ value: current, label: current }, ...options]
      : options;
  // "" shows the placeholder; when "nothing chosen" is a listed choice it stands as EMPTY.
  const shown = current === '' ? (emptyLabel === undefined ? '' : EMPTY) : current;

  return (
    <>
      <Select
        value={shown}
        disabled={disabled}
        required={required}
        onValueChange={(next) => {
          const chosen = next === EMPTY ? '' : next;
          setOwn(chosen);
          onValueChange?.(chosen);
        }}
      >
        <SelectTrigger
          id={id}
          size={size}
          aria-label={ariaLabel}
          aria-labelledby={ariaLabelledBy}
          aria-describedby={ariaDescribedBy}
          aria-invalid={invalid}
          aria-required={required}
          onBlur={onBlur}
          className={cn('w-full min-w-0', className)}
        >
          <SelectValue placeholder={placeholder ?? emptyLabel} />
        </SelectTrigger>
        <SelectContent>
          {emptyLabel === undefined ? null : <SelectItem value={EMPTY}>{emptyLabel}</SelectItem>}
          {offered.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {name === undefined ? null : (
        <input type="hidden" name={name} value={current} disabled={disabled} />
      )}
    </>
  );
}
