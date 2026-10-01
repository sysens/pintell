'use client';

import { ThemeToggle, type ThemePreference, type ThemeToggleLabels } from '@pintell/ui';
import { useTheme } from 'next-themes';

function isPreference(value: string | undefined): value is ThemePreference {
  return value === 'light' || value === 'dark' || value === 'system';
}

/** Light / dark / device theme menu, stored by next-themes. */
export function ThemeSwitcher({
  labels,
  className,
}: {
  labels: ThemeToggleLabels;
  className?: string;
}) {
  const { theme, setTheme } = useTheme();
  return (
    <ThemeToggle
      value={isPreference(theme) ? theme : undefined}
      onValueChange={setTheme}
      labels={labels}
      className={className}
    />
  );
}
