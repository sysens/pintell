import { IconTile } from '@pintell/ui';
import { Building2Icon, ScrollTextIcon, WorkflowIcon, type LucideIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';

import { ConsoleBrand } from './console-brand';
import { LocaleSwitcher } from './locale-switcher';
import { ThemeSwitcher } from './theme-switcher';

const POINTS: readonly { key: 'vendors' | 'pipeline' | 'audit'; icon: LucideIcon }[] = [
  { key: 'vendors', icon: Building2Icon },
  { key: 'pipeline', icon: WorkflowIcon },
  { key: 'audit', icon: ScrollTextIcon },
];

/**
 * The near-black half of the split screen: what the console is for, in three lines, and
 * one live figure when there is one. In the dark theme it is a raised card instead, so it
 * never turns into a white slab at night.
 */
function BrandPanel({ figure }: { figure: ReactNode }) {
  const t = useTranslations('consoleLayout.signIn');
  return (
    <aside className="bg-foreground text-background dark:bg-card dark:text-card-foreground relative hidden flex-col justify-between gap-12 p-10 lg:flex xl:p-14 dark:border-r">
      <ConsoleBrand tone="inverse" />
      <div className="flex max-w-md flex-col gap-8">
        <p className="text-[1.875rem] leading-[1.1] font-semibold tracking-[-0.03em] text-balance">
          {t('panelTitle')}
        </p>
        <ul className="flex flex-col gap-4">
          {POINTS.map(({ key, icon: Icon }) => (
            <li key={key} className="flex items-center gap-3.5">
              <IconTile variant="soft" size="sm" className="text-current">
                <Icon aria-hidden="true" />
              </IconTile>
              <span className="text-[0.9375rem] opacity-80">{t(`points.${key}`)}</span>
            </li>
          ))}
        </ul>
        {figure}
      </div>
      <p className="text-sm opacity-60">{t('restricted')}</p>
    </aside>
  );
}

/**
 * Frame of the pages outside the console shell (sign-in, no access, access failure): a
 * split screen like the public site's auth pages, the brand panel beside the content on
 * white. Below `lg` only the content remains, under a slim brand bar.
 */
export function AuthFrame({
  figure = null,
  children,
}: {
  /** A live figure for the brand panel (sign-in only; other pages stay static). */
  figure?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="bg-background grid min-h-dvh lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
      <BrandPanel figure={figure} />
      <div className="flex min-w-0 flex-col">
        <header className="flex h-16 items-center justify-between gap-3 px-4 sm:px-8">
          <span className="lg:invisible">
            <ConsoleBrand />
          </span>
          <div className="flex items-center gap-1.5">
            <LocaleSwitcher />
            <ThemeSwitcher />
          </div>
        </header>
        <main
          id="main"
          className="flex flex-1 items-start justify-center px-4 pt-6 pb-16 sm:items-center sm:px-8"
        >
          {children}
        </main>
      </div>
    </div>
  );
}
