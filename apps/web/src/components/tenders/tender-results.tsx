import { MAX_PAGE, type TenderListResponse, type TenderSort } from '@pintell/contracts';
import type { Locale } from '@pintell/i18n';
import {
  Button,
  EmptyState,
  Frame,
  FrameFooter,
  FrameHeader,
  FramePanel,
  ListCardHeader,
  Pagination,
} from '@pintell/ui';
import { SearchXIcon } from 'lucide-react';
import { getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';

import { Link } from '@/i18n/navigation';
import { formatNumber } from '@/lib/format/numbers';
import {
  EMPTY_TENDER_QUERY,
  hasActiveFilters,
  tendersHref,
  type TenderQuery,
} from '@/lib/tenders/filters';

import { ResultsRegion } from './list-navigation';
import { SortSelect } from './sort-select';
import { TenderRow } from './tender-row';

/**
 * The result list in a ReUI frame, in the data-grid look: a toolbar with the
 * count, the filters button on small screens, the order and the applied
 * filters; column captions; the rows; and numbered pages with the record range
 * and the depth-cap note.
 */
export async function TenderResults({
  result,
  query,
  pageCapped,
  ignored = [],
  locale,
  chips,
  filters,
}: {
  result: TenderListResponse;
  query: TenderQuery;
  pageCapped: boolean;
  /** URL parameters whose value was not understood and was left out of the search. */
  ignored?: readonly string[];
  locale: Locale;
  /** The applied-filter chips, removable one by one. */
  chips?: ReactNode;
  /** The facet sheet trigger shown below `lg`, where the sidebar is hidden. */
  filters?: ReactNode;
}) {
  const t = await getTranslations('webTenders');
  const common = await getTranslations('common');
  const sortOptions: Record<TenderSort, string> = {
    relevance: t('sort.relevance'),
    published: t('sort.published'),
    deadline: t('sort.deadline'),
    value: t('sort.value'),
  };
  const number = (value: number) => formatNumber(value, locale);
  const pages = Math.ceil(result.total / result.pageSize);
  const totalPages = Math.min(pages, MAX_PAGE);
  const count = result.totalIsEstimate
    ? t('list.estimate', { count: result.total })
    : common('count.results', { count: result.total });
  const first = (result.page - 1) * result.pageSize + 1;
  const range = common('pagination.range', {
    from: number(first),
    to: number(first + result.items.length - 1),
    total: number(result.total),
  });
  return (
    <ResultsRegion updatingLabel={t('facets.updating')}>
      <Frame>
        <FrameHeader className="gap-3">
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
            <h2 className="text-heading font-display text-base font-semibold tabular-nums">
              <span className="sr-only">{t('list.resultsHeading')}: </span>
              {count}
            </h2>
            <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
              {filters}
              <SortSelect label={t('list.sortLabel')} options={sortOptions} />
            </div>
          </div>
          {chips}
          {ignored.length === 0 ? null : (
            <p role="status" className="text-muted-foreground text-xs">
              {t('list.ignored', { names: ignored.join(', ') })}
            </p>
          )}
        </FrameHeader>
        {result.items.length === 0 ? (
          <FramePanel className="p-0">
            <EmptyState
              icon={<SearchXIcon />}
              title={t('list.emptyTitle')}
              description={query.focus ? t('feed.emptyFocus') : t('list.emptyBody')}
              className="rounded-none border-0 bg-transparent"
              action={
                hasActiveFilters(query) ? (
                  <Button asChild variant="outline">
                    <Link
                      href={tendersHref({
                        ...EMPTY_TENDER_QUERY,
                        focus: query.focus,
                        view: query.view,
                      })}
                    >
                      {t('list.emptyAction')}
                    </Link>
                  </Button>
                ) : query.focus ? (
                  <Button asChild variant="outline">
                    <Link href={tendersHref({ ...query, focus: false, page: 1 })}>
                      {t('feed.showArchive')}
                    </Link>
                  </Button>
                ) : undefined
              }
            />
          </FramePanel>
        ) : (
          <FramePanel className="p-0">
            <ListCardHeader
              identity={t('columns.tender')}
              details={t('columns.details')}
              status={t('columns.stage')}
              className="bg-muted/40 border-b"
            />
            <ol className="divide-y">
              {result.items.map((tender) => (
                <li key={tender.id}>
                  <TenderRow tender={tender} variant="row" />
                </li>
              ))}
            </ol>
          </FramePanel>
        )}
        {totalPages > 1 || pages > MAX_PAGE || pageCapped ? (
          <FrameFooter className="gap-2 py-3">
            <Pagination
              page={result.page}
              totalPages={totalPages}
              info={range}
              labels={{
                navigation: common('pagination.label'),
                previous: common('pagination.previous'),
                next: common('pagination.next'),
                page: (target) => common('pagination.page', { page: target }),
                position: (page, total) => common('pagination.pageOf', { page, total }),
              }}
              formatNumber={number}
              getHref={(page) => tendersHref({ ...query, page })}
              renderLink={({ href, className, rel, children, ...rest }) => (
                <Link href={href} className={className} rel={rel} aria-label={rest['aria-label']}>
                  {children}
                </Link>
              )}
            />
            {pages > MAX_PAGE || pageCapped ? (
              <p className="text-muted-foreground text-center text-xs sm:text-left">
                {common('pagination.depthCapped', { max: number(MAX_PAGE) })}
              </p>
            ) : null}
          </FrameFooter>
        ) : null}
      </Frame>
    </ResultsRegion>
  );
}
