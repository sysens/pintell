'use client';

import { THEME_PREFERENCES, ThemeToggle } from '@pintell/ui';
import { useTheme } from 'next-themes';
import { useTranslations } from 'next-intl';

/** Light / dark / system, stored by next-themes. */
export function ThemeSwitcher() {
  const t = useTranslations('common.theme');
  const { theme, setTheme } = useTheme();
  return (
    <ThemeToggle
      value={THEME_PREFERENCES.find((preference) => preference === theme)}
      onValueChange={setTheme}
      labels={{ toggle: t('label'), light: t('light'), dark: t('dark'), system: t('system') }}
    />
  );
}
