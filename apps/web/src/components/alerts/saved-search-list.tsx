'use client';

import { MAX_SAVED_SEARCHES } from '@pintell/contracts';
import { Button, EmptyState, ErrorState, Skeleton } from '@pintell/ui';
import { BellPlusIcon, PlusIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { Link } from '@/i18n/navigation';
import { useSavedSearches } from '@/lib/alerts/queries';
import { useApiErrorMessage } from '@/lib/api/browser';
import { routes } from '@/lib/routes';

import { SavedSearchRow } from './saved-search-row';

/** The organization member's saved searches, newest first, with how many of the allowed slots are used. */
export function SavedSearchList() {
  const t = useTranslations('webAlerts.saved');
  const common = useTranslations('common.action');
  const describe = useApiErrorMessage();
  const searches = useSavedSearches();
  if (searches.data === undefined) {
    return searches.error === null ? (
      <div className="flex flex-col gap-3" aria-busy="true">
        <Skeleton className="h-40 w-full rounded-lg" />
        <Skeleton className="h-40 w-full rounded-lg" />
      </div>
    ) : (
      <ErrorState
        title={t('loadFailed')}
        description={describe(searches.error)}
        retryLabel={common('retry')}
        onRetry={() => void searches.refetch()}
      />
    );
  }
  if (searches.data.length === 0) {
    return (
      <EmptyState
        icon={<BellPlusIcon />}
        title={t('emptyTitle')}
        description={t('emptyBody')}
        action={
          <Button asChild>
            <Link href={routes.tenders}>{t('toTenders')}</Link>
          </Button>
        }
      />
    );
  }
  return (
    <section aria-labelledby="saved-searches-count" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2
          id="saved-searches-count"
          className="text-heading text-base font-semibold tracking-tight tabular-nums"
        >
          {t('count', { count: searches.data.length, max: MAX_SAVED_SEARCHES })}
        </h2>
        <Button asChild variant="outline" size="sm" className="max-sm:h-11">
          <Link href={routes.tenders}>
            <PlusIcon aria-hidden="true" />
            {t('new')}
          </Link>
        </Button>
      </div>
      <ul className="flex flex-col gap-3">
        {searches.data.map((search) => (
          <SavedSearchRow key={search.id} search={search} />
        ))}
      </ul>
    </section>
  );
}
