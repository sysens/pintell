import { cn } from '@pintell/ui';
import { BriefcaseBusinessIcon, LayoutListIcon, type LucideIcon } from 'lucide-react';
import { getTranslations } from 'next-intl/server';

import { Link } from '@/i18n/navigation';
import type { TenderQuery } from '@/lib/tenders/filters';
import { listModeHref, listModeOf } from '@/lib/tenders/list-modes';

/**
 * The buttons of the list switch. "Tenders" is the feed and the archive in
 * one: it opens on open opportunities, and the status filter reaches the
 * closed ones. Forecasting is left out for now (user, 2026-12-04); its list
 * still opens from its own address.
 */
const BUTTONS = ['tenders', 'job_board'] as const;
type Button = (typeof BUTTONS)[number];

const ICONS: Readonly<Record<Button, LucideIcon>> = {
  tenders: LayoutListIcon,
  job_board: BriefcaseBusinessIcon,
};

/**
 * The list switch: tenders, then the job board. Each is a plain link, so the
 * URL alone carries the choice; on phones two columns, where a long label
 * wraps rather than being cut.
 */
export async function FeedModeSwitch({ query }: { query: TenderQuery }) {
  const t = await getTranslations('webTenders.feed');
  const labels: Readonly<Record<Button, string>> = {
    tenders: t('tendersMode'),
    job_board: t('jobBoardMode'),
  };
  const current = listModeOf(query);
  const active: Readonly<Record<Button, boolean>> = {
    tenders: current === 'focus' || current === 'archive',
    job_board: current === 'job_board',
  };
  return (
    <nav aria-label={t('modeLabel')} className="max-sm:w-full">
      <ul className="grid w-full grid-cols-2 gap-1.5 sm:inline-flex sm:w-auto">
        {BUTTONS.map((button) => {
          const Icon = ICONS[button];
          return (
            <li key={button} className="min-w-0 sm:flex-none">
              <Link
                href={listModeHref(query, button === 'tenders' ? 'focus' : button)}
                scroll={false}
                aria-current={active[button] ? 'page' : undefined}
                className={cn(
                  'label-mono focus-visible:ring-ring inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-full border px-3 py-1.5 text-center leading-tight transition-colors duration-150 outline-none focus-visible:ring-2 sm:h-9 sm:min-h-0 sm:px-4 sm:py-0 sm:whitespace-nowrap',
                  active[button]
                    ? 'bg-primary text-primary-foreground border-primary'
                    : 'text-foreground hover:border-foreground/60 border-border-strong',
                )}
              >
                <Icon aria-hidden="true" className="size-4 shrink-0" />
                {labels[button]}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
