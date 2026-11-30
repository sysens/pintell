import type { ExpertSearch, ExpertSearchState } from '@pintell/contracts';
import { cn, type BadgeVariant } from '@pintell/ui';
import { useLocale, useTranslations } from 'next-intl';

import { Link } from '@/i18n/navigation';
import { formatCalendarDate } from '@/lib/format/dates';
import { routes } from '@/lib/routes';

export const SEARCH_STATE_VARIANT: Readonly<Record<ExpertSearchState, BadgeVariant>> = {
  uploading: 'outline',
  processing: 'info-light',
  reading: 'info-light',
  ready: 'success-light',
  failed: 'destructive-light',
};

/** The state is written out beside it; the square's colour only repeats it. */
const SEARCH_STATE_MARKER: Readonly<Record<ExpertSearchState, string>> = {
  uploading: 'border-foreground border border-dashed',
  processing: 'bg-electric',
  reading: 'bg-electric',
  ready: 'bg-success',
  failed: 'bg-destructive',
};

/**
 * The organization's searches, newest first, as ledger rows: the document's
 * name, when it was uploaded and how many positions it named, and its state.
 * Each opens its positions and experts.
 */
export function SearchList({ searches }: { searches: readonly ExpertSearch[] }) {
  const t = useTranslations('webExperts.search');
  const locale = useLocale();
  if (searches.length === 0) {
    return <p className="text-muted-foreground text-sm">{t('list.empty')}</p>;
  }
  return (
    <ul className="border-heading divide-y border-t">
      {searches.map((search) => (
        <li key={search.id}>
          <Link
            href={routes.expertSearch(search.id)}
            className="hover:bg-accent/30 focus-visible:ring-ring grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 px-1 py-3 transition-colors duration-150 outline-none focus-visible:ring-2"
          >
            <span className="flex min-w-0 flex-col gap-1">
              <span className="text-heading truncate text-sm font-semibold">{search.title}</span>
              <span className="label-mono text-muted-foreground">
                {t('list.uploaded', {
                  date: formatCalendarDate(search.createdAt.slice(0, 10), locale),
                })}
                {search.state === 'ready'
                  ? ` / ${t('list.positions', { count: search.positionsFound })}`
                  : ''}
              </span>
            </span>
            <span className="label-mono text-heading inline-flex items-center gap-2">
              <span
                aria-hidden="true"
                className={cn('size-2 shrink-0', SEARCH_STATE_MARKER[search.state])}
              />
              {t(`state.${search.state}`)}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
