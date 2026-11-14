import type { ExpertSearch, ExpertSearchState } from '@pintell/contracts';
import { Badge, type BadgeVariant } from '@pintell/ui';
import { FileTextIcon } from 'lucide-react';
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

/** The organization's searches, newest first: each opens its positions and experts. */
export function SearchList({ searches }: { searches: readonly ExpertSearch[] }) {
  const t = useTranslations('webExperts.search');
  const locale = useLocale();
  if (searches.length === 0) {
    return <p className="text-muted-foreground text-sm">{t('list.empty')}</p>;
  }
  return (
    <ul className="flex flex-col gap-2">
      {searches.map((search) => (
        <li key={search.id}>
          <Link
            href={routes.expertSearch(search.id)}
            className="bg-card hover:border-border-strong focus-visible:ring-ring flex items-center gap-3 rounded-md border p-3 transition-colors duration-150 outline-none focus-visible:ring-2"
          >
            <FileTextIcon aria-hidden="true" className="text-muted-foreground size-5 shrink-0" />
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="text-heading truncate text-sm font-semibold">{search.title}</span>
              <span className="text-muted-foreground text-xs">
                {t('list.uploaded', {
                  date: formatCalendarDate(search.createdAt.slice(0, 10), locale),
                })}
                {search.state === 'ready'
                  ? ` · ${t('list.positions', { count: search.positionsFound })}`
                  : ''}
              </span>
            </span>
            <Badge variant={SEARCH_STATE_VARIANT[search.state]}>{t(`state.${search.state}`)}</Badge>
          </Link>
        </li>
      ))}
    </ul>
  );
}
