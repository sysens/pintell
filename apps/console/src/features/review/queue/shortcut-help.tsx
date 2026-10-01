'use client';

import { useTranslations } from 'next-intl';

import { SectionCard } from '@/components/data/section-card';

/** Key names are technical values, the same in every language. */
const SHORTCUTS = [
  { keys: ['J', '↓'], action: 'next' },
  { keys: ['K', '↑'], action: 'previous' },
  { keys: ['A'], action: 'approve' },
  { keys: ['R'], action: 'reject' },
  { keys: ['Enter', 'O'], action: 'open' },
  { keys: ['?'], action: 'help' },
] as const;

/** The shortcut list, toggled with `?` or the header button. */
export function ShortcutHelp({ id }: { id: string }) {
  const t = useTranslations('consoleReview.queue.shortcuts');
  return (
    <section id={id} aria-label={t('title')}>
      <SectionCard title={t('title')} description={t('paused')}>
        <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2 xl:grid-cols-3">
          {SHORTCUTS.map((shortcut) => (
            <div key={shortcut.action} className="flex items-center gap-3">
              <dt className="flex min-w-20 gap-1">
                {shortcut.keys.map((key) => (
                  <kbd
                    key={key}
                    className="bg-muted rounded-sm border px-1.5 font-mono text-xs leading-5"
                  >
                    {key}
                  </kbd>
                ))}
              </dt>
              <dd>{t(shortcut.action)}</dd>
            </div>
          ))}
        </dl>
      </SectionCard>
    </section>
  );
}
