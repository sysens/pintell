import { cn } from '@pintell/ui';
import {
  ArchiveIcon,
  BriefcaseBusinessIcon,
  RadarIcon,
  TelescopeIcon,
  type LucideIcon,
} from 'lucide-react';
import { getTranslations } from 'next-intl/server';

import { Link } from '@/i18n/navigation';
import type { TenderQuery } from '@/lib/tenders/filters';
import { LIST_MODES, listModeHref, listModeOf, type ListMode } from '@/lib/tenders/list-modes';

const ICONS: Readonly<Record<ListMode, LucideIcon>> = {
  focus: RadarIcon,
  archive: ArchiveIcon,
  forecasting: TelescopeIcon,
  job_board: BriefcaseBusinessIcon,
};

/**
 * The list switch: open opportunities, the whole archive, forecasting and the
 * job board. Each is a plain link, so the URL alone carries the choice; on
 * phones two columns, where a long label wraps rather than being cut.
 */
export async function FeedModeSwitch({ query }: { query: TenderQuery }) {
  const t = await getTranslations('webTenders.feed');
  const labels: Readonly<Record<ListMode, string>> = {
    focus: t('focusMode'),
    archive: t('archiveMode'),
    forecasting: t('forecastingMode'),
    job_board: t('jobBoardMode'),
  };
  const current = listModeOf(query);
  return (
    <nav aria-label={t('modeLabel')} className="max-sm:w-full">
      <ul className="bg-muted grid w-full grid-cols-2 gap-1 rounded-lg p-1 sm:inline-flex sm:w-auto">
        {LIST_MODES.map((mode) => {
          const Icon = ICONS[mode];
          const active = mode === current;
          return (
            <li key={mode} className="min-w-0 sm:flex-none">
              <Link
                href={listModeHref(query, mode)}
                scroll={false}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'focus-visible:ring-ring inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-md px-2.5 py-1.5 text-center text-sm leading-tight font-medium transition-colors duration-150 outline-none focus-visible:ring-2 sm:h-8 sm:min-h-0 sm:px-3 sm:py-0 sm:whitespace-nowrap',
                  active
                    ? 'bg-background text-heading font-semibold shadow-xs'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                <Icon aria-hidden="true" className="size-4 shrink-0" />
                {labels[mode]}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
