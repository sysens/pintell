import type { TenderListItem } from '@pintell/contracts';
import { useTranslations } from 'next-intl';

import { Container } from '@/components/layout/container';
import { Link } from '@/i18n/navigation';
import { EMPTY_TENDER_QUERY, tendersHref } from '@/lib/tenders/filters';
import { listModeHref } from '@/lib/tenders/list-modes';

import { LatestRow, type LatestRowDetail } from './latest-row';
import { dim, SectionHeading, sectionLinkClass } from './section-heading';

/** One list of the block: heading with its "view all" link, then the rows or a one-line state. */
function LatestColumn({
  id,
  title,
  href,
  empty,
  items,
  detail,
  today,
}: {
  id: string;
  title: string;
  href: string;
  empty: string;
  /** Null when the list could not be loaded. */
  items: TenderListItem[] | null;
  detail: LatestRowDetail;
  today: string;
}) {
  const t = useTranslations('webHome.latest');
  const headingId = `${id}-heading`;
  return (
    <section aria-labelledby={headingId} className="flex min-w-0 flex-col">
      <div className="flex items-center justify-between gap-4 border-b py-5">
        <h3 id={headingId} className="text-display text-heading text-lg sm:text-xl">
          {title}
        </h3>
        <Link href={href} aria-describedby={headingId} className={sectionLinkClass}>
          {t('viewAll')}
        </Link>
      </div>
      {items === null || items.length === 0 ? (
        <p className="text-muted-foreground flex flex-1 items-center justify-center py-12 text-center text-sm">
          {items === null ? t('unavailable') : empty}
        </p>
      ) : (
        <ol className="divide-y">
          {items.map((item) => (
            <LatestRow key={item.id} item={item} detail={detail} today={today} />
          ))}
        </ol>
      )}
    </section>
  );
}

/**
 * The newest open calls for individual consultants beside the newest open
 * tenders for organisations, two ruled columns under a heavy top rule (stacked
 * on narrow screens). Each list fails on its own: the other still shows.
 */
export function LatestOpportunities({
  jobs,
  tenders,
  today,
}: {
  jobs: TenderListItem[] | null;
  tenders: TenderListItem[] | null;
  /** `YYYY-MM-DD` (UTC) the posting ages are counted to. */
  today: string;
}) {
  const t = useTranslations('webHome.latest');
  // The column's own list: every open tender for organisations, not only the focus region's.
  const tendersListHref = tendersHref({
    ...EMPTY_TENDER_QUERY,
    focus: false,
    stage: ['open'],
    eligibility: 'organisation',
    sort: 'published',
  });
  return (
    <section aria-labelledby="latest-heading" className="bg-background">
      <Container className="flex flex-col gap-12 py-20 lg:py-28">
        <SectionHeading
          id="latest-heading"
          title={t.rich('title', { dim })}
          lead={t('lead')}
          action={
            <Link
              href={listModeHref(EMPTY_TENDER_QUERY, 'forecasting')}
              className={sectionLinkClass}
            >
              {t('forecast')}
            </Link>
          }
        />
        <div className="border-heading grid gap-x-12 border-t max-lg:divide-y lg:grid-cols-2">
          <LatestColumn
            id="latest-jobs"
            title={t('jobs')}
            href={listModeHref(EMPTY_TENDER_QUERY, 'job_board')}
            empty={t('jobsEmpty')}
            items={jobs}
            detail="source"
            today={today}
          />
          <LatestColumn
            id="latest-tenders"
            title={t('tenders')}
            href={tendersListHref}
            empty={t('tendersEmpty')}
            items={tenders}
            detail="category"
            today={today}
          />
        </div>
      </Container>
    </section>
  );
}
