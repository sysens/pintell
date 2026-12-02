'use client';

import { cn } from '@pintell/ui';
import { useTranslations } from 'next-intl';

import { Link, usePathname } from '@/i18n/navigation';
import { useCitationDock } from '@/lib/citations/dock-store';
import { recordHref, recordSection, toDocked, type Cited } from '@/lib/citations/docked';

const BADGE =
  'focus-visible:ring-ring inline-flex h-4 min-w-4 items-center justify-center rounded-sm px-1 align-super text-[0.625rem] leading-none font-bold tabular-nums outline-none focus-visible:ring-2';

/**
 * One citation number. A passage opens in the dock beside the page; a record
 * (a live tender row, not a document) is a link — outlined rather than filled,
 * so it does not promise a pane it cannot open.
 */
export function CiteBadge({ source, number }: { source: Cited; number: number }) {
  const t = useTranslations('webChat.cite');
  const pathname = usePathname();
  const show = useCitationDock((state) => state.show);
  const openKey = useCitationDock((state) => state.open?.key ?? null);
  const docked = toDocked(source);
  if (docked === null) {
    const section = recordSection(source);
    const label =
      source.noticeId === null
        ? t('recordList')
        : section === 'radar'
          ? t('recordRadar')
          : t('record');
    return (
      <Link
        href={recordHref(source.noticeId, section)}
        title={`${source.title} — ${label}`}
        aria-label={t('number', { number, label })}
        className={cn(BADGE, 'border-sky text-link border')}
      >
        {number}
      </Link>
    );
  }
  const active = openKey === docked.key;
  return (
    <button
      type="button"
      title={source.title}
      aria-label={t('number', { number, label: t('open', { title: source.title }) })}
      aria-pressed={active}
      onClick={() => {
        show(docked, pathname);
      }}
      className={cn(
        BADGE,
        active
          ? 'bg-navy text-navy-foreground'
          : 'bg-primary text-primary-foreground hover:bg-primary-hover',
      )}
    >
      {number}
    </button>
  );
}
