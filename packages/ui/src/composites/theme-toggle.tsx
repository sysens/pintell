'use client';

import { MonitorIcon, MoonIcon, SunIcon } from 'lucide-react';

import { Button } from '../ui/button.js';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '../ui/dropdown-menu.js';

export const THEME_PREFERENCES = ['light', 'dark', 'system'] as const;
export type ThemePreference = (typeof THEME_PREFERENCES)[number];

function isThemePreference(value: string): value is ThemePreference {
  return THEME_PREFERENCES.some((preference) => preference === value);
}

export interface ThemeToggleLabels {
  /** Accessible name of the icon button, e.g. "Theme". */
  toggle: string;
  light: string;
  dark: string;
  system: string;
}

export interface ThemeToggleProps {
  /** The stored preference; undefined until the app knows it (before hydration). */
  value: ThemePreference | undefined;
  onValueChange: (preference: ThemePreference) => void;
  labels: ThemeToggleLabels;
  className?: string;
}

const ICONS = { light: SunIcon, dark: MoonIcon, system: MonitorIcon } as const;

/**
 * Light / dark / system menu behind an icon button. Presentational: wire it to
 * next-themes (`theme`, `setTheme`). The trigger icon follows the applied
 * `.dark` class through CSS, so it never mismatches during hydration.
 */
export function ThemeToggle({ value, onValueChange, labels, className }: ThemeToggleProps) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" aria-label={labels.toggle} className={className}>
          <SunIcon aria-hidden="true" className="dark:hidden" />
          <MoonIcon aria-hidden="true" className="hidden dark:block" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-36">
        <DropdownMenuRadioGroup
          value={value}
          onValueChange={(next) => {
            if (isThemePreference(next)) {
              onValueChange(next);
            }
          }}
        >
          {THEME_PREFERENCES.map((preference) => {
            const Icon = ICONS[preference];
            return (
              <DropdownMenuRadioItem key={preference} value={preference}>
                <Icon aria-hidden="true" />
                {labels[preference]}
              </DropdownMenuRadioItem>
            );
          })}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
