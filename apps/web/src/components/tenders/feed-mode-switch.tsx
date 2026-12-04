import { cn } from '@pintell/ui';
import { ArchiveIcon, BriefcaseBusinessIcon, RadarIcon, type LucideIcon } from 'lucide-react';
import { getTranslations } from 'next-intl/server';

import { Link } from '@/i18n/navigation';
import type { TenderQuery } from '@/lib/tenders/filters';
import { listModeHref, listModeOf, type ListMode } from '@/lib/tenders/list-modes';

/** The two halves of one list: open opportunities, or everything ever published. */
const SCOPES = ['focus', 'archive'] as const;
/**
 * The named views shown beside it. Forecasting is left out for now (user,
 * 2026-12-04); its list still opens from its own address.
 */
const VIEWS = ['job_board'] as const;
type Shown = (typeof SCOPES)[number] | (typeof VIEWS)[number];

const ICONS: Readonly<Record<Shown, LucideIcon>> = {
  focus: RadarIcon,
  archive: ArchiveIcon,
  job_board: BriefcaseBusinessIcon,
};

const ITEM =
  'label-mono focus-visible:ring-ring inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-full px-3 py-1.5 text-center leading-tight transition-colors duration-150 outline-none focus-visible:ring-2 sm:h-8 sm:min-h-0 sm:px-4 sm:py-0 sm:whitespace-nowrap';

/**
 * The list switch: open opportunities or the whole archive as one control,
 * then the job board. Each choice is a plain link, so the URL alone carries
 * it; on phones the two halves share a row and a long label wraps rather
 * than being cut.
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
  const link = (mode: Shown) => {
    const Icon = ICONS[mode];
    const active = mode === current;
    return (
      <Link
        href={listModeHref(query, mode)}
        scroll={false}
        aria-current={active ? 'page' : undefined}
        className={cn(
          ITEM,
          active ? 'bg-primary text-primary-foreground' : 'text-foreground hover:bg-muted',
        )}
      >
        <Icon aria-hidden="true" className="size-4 shrink-0" />
        {labels[mode]}
      </Link>
    );
  };
  return (
    <nav
      aria-label={t('modeLabel')}
      className="flex flex-col gap-1.5 max-sm:w-full sm:flex-row sm:items-center"
    >
      <ul className="border-border-strong grid w-full grid-cols-2 rounded-full border p-0.5 sm:inline-flex sm:w-auto">
        {SCOPES.map((mode) => (
          <li key={mode} className="min-w-0 sm:flex-none">
            {link(mode)}
          </li>
        ))}
      </ul>
      <ul className="border-border-strong flex w-full rounded-full border p-0.5 sm:w-auto">
        {VIEWS.map((mode) => (
          <li key={mode} className="min-w-0 flex-1 sm:flex-none">
            {link(mode)}
          </li>
        ))}
      </ul>
    </nav>
  );
}
