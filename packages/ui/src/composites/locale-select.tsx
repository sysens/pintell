'use client';

import { GlobeIcon } from 'lucide-react';

import { cn } from '../lib/cn.js';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../ui/select.js';

/** Interface languages, in the order they are offered. */
export const UI_LOCALES = ['uz', 'en', 'ru'] as const;
export type UiLocale = (typeof UI_LOCALES)[number];

function isUiLocale(value: string): value is UiLocale {
  return UI_LOCALES.some((locale) => locale === value);
}

export interface LocaleSelectProps {
  value: UiLocale;
  onValueChange: (locale: UiLocale) => void;
  /** Each language's name as shown in the menu (usually its own name: O'zbekcha, English, Русский). */
  localeNames: Readonly<Record<UiLocale, string>>;
  /** Accessible name of the control, e.g. "Language". */
  label: string;
  size?: 'sm' | 'md';
  /** Show the language code (`UZ`) in the trigger instead of the full name, for tight headers. */
  compact?: boolean;
  className?: string;
}

/** Header language switcher. Presentational: routing to the new locale is the app's job. */
export function LocaleSelect({
  value,
  onValueChange,
  localeNames,
  label,
  size = 'sm',
  compact = false,
  className,
}: LocaleSelectProps) {
  return (
    <Select
      value={value}
      onValueChange={(next) => {
        if (isUiLocale(next)) {
          onValueChange(next);
        }
      }}
    >
      <SelectTrigger size={size} aria-label={label} className={cn('gap-1.5', className)}>
        <GlobeIcon aria-hidden="true" />
        {compact ? (
          <SelectValue>
            <span aria-hidden="true" className="font-semibold tracking-wide uppercase">
              {value}
            </span>
            <span lang={value} className="sr-only">
              {localeNames[value]}
            </span>
          </SelectValue>
        ) : (
          <SelectValue />
        )}
      </SelectTrigger>
      <SelectContent align="end">
        {UI_LOCALES.map((locale) => (
          <SelectItem key={locale} value={locale} lang={locale}>
            {localeNames[locale]}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
