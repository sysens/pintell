import type { AwardBidder, AwardFeedItem } from '@pintell/contracts';
import { cn } from '@pintell/ui';
import { useLocale, useTranslations } from 'next-intl';

import { ExternalLink } from '@/components/common/external-link';
import { CountryFlag } from '@/components/tenders/country-flag';
import { Link } from '@/i18n/navigation';
import { formatCalendarDate } from '@/lib/format/dates';
import { formatNumber } from '@/lib/format/numbers';
import { countryList, upstreamLabel } from '@/lib/i18n/upstream';
import { routes } from '@/lib/routes';
import { countryIso2 } from '@/lib/tenders/country-codes';

import { BidderGroups, useBidderLabels } from './bidder-groups';
import { RowDisclosure } from './row-disclosure';

/**
 * The ledger's columns once its container is wide enough: date, contract,
 * winner, price and bidders. Narrower, a row stacks into three lines.
 */
const COLUMNS = '@3xl:grid-cols-[6.5rem_minmax(0,1fr)_minmax(0,13rem)_9.5rem_6.5rem]';
const ROW = cn(
  'grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-5 gap-y-2.5 py-3.5 @3xl:items-center',
  COLUMNS,
);
/** The panel lines up with the contract column, under the title. */
const PANEL_INDENT = '@3xl:pl-[7.75rem]';

function Slash() {
  return (
    <span aria-hidden="true" className="text-muted-foreground/50 shrink-0">
      /
    </span>
  );
}

/** The column titles above the rows; each cell also names itself to screen readers. */
export function AwardColumns() {
  const t = useTranslations('webAwards.columns');
  return (
    <div
      aria-hidden="true"
      className={cn(
        'label-mono text-muted-foreground border-heading hidden gap-x-5 border-b pb-2 @3xl:grid',
        COLUMNS,
      )}
    >
      <span>{t('date')}</span>
      <span>{t('contract')}</span>
      <span>{t('winner')}</span>
      <span className="text-right">{t('price')}</span>
      <span className="text-right">{t('bidders')}</span>
    </div>
  );
}

function Winner({ bidder, others }: { bidder: AwardBidder | undefined; others: number }) {
  const t = useTranslations('webAwards');
  const locale = useLocale();
  return (
    <div className="col-start-1 row-start-2 flex min-w-0 flex-col gap-0.5 @3xl:col-start-3 @3xl:row-start-1">
      <span className="sr-only">{t('groups.awarded')}: </span>
      {bidder === undefined ? (
        <span className="text-muted-foreground text-sm">{t('item.noWinner')}</span>
      ) : (
        <>
          {bidder.companySlug === null ? (
            <span className="text-heading line-clamp-2 text-sm font-semibold">{bidder.name}</span>
          ) : (
            <Link
              href={routes.company(bidder.companySlug)}
              className="text-heading line-clamp-2 text-sm font-semibold underline-offset-4 hover:underline"
            >
              {bidder.name}
            </Link>
          )}
          <span className="label-mono text-muted-foreground flex flex-wrap items-center gap-x-2">
            {bidder.country === null ? null : (
              <span className="inline-flex items-center gap-1.5">
                <CountryFlag code={countryIso2(bidder.country)} className="h-2.5 w-3.5" />
                {upstreamLabel(locale, 'country', bidder.country)}
              </span>
            )}
            {bidder.jvMembers.length > 1 ? <span>{t('item.jvBadge')}</span> : null}
            {others > 0 ? <span>{t('item.moreWinners', { count: others })}</span> : null}
          </span>
        </>
      )}
    </div>
  );
}

/**
 * One finished contract as a ledger row: the award date, the contract (sector,
 * country, project and source on one mono line above its title), the winner,
 * the price set in the wide face and the number of bidders. The bidder lists
 * (awarded, evaluated and rejected, with prices and reasons) open below the
 * row from that number.
 */
export function AwardRow({ award }: { award: AwardFeedItem }) {
  const locale = useLocale();
  const t = useTranslations('webAwards');
  const enums = useTranslations('enums');
  const labels = useBidderLabels('webAwards.item');
  const { awarded, evaluated, rejected } = award.bidders;
  const bidders = awarded.length + evaluated.length + rejected.length;
  const sector =
    award.subcategory === null
      ? enums(`category.${award.category}`)
      : `${enums(`categoryShort.${award.category}`)} / ${enums(`subcategoryShort.${award.subcategory}`)}`;
  const breakdown = [
    evaluated.length > 0 ? t('item.evaluatedCount', { count: evaluated.length }) : null,
    rejected.length > 0 ? t('item.rejectedCount', { count: rejected.length }) : null,
  ].filter((part) => part !== null);
  const cells = (
    <>
      <p className="label-mono text-muted-foreground col-start-1 row-start-3 @3xl:row-start-1">
        <span className="sr-only">{t('item.date')}: </span>
        {award.awardDate === null ? '—' : formatCalendarDate(award.awardDate, locale)}
      </p>
      <div className="col-span-2 col-start-1 row-start-1 flex min-w-0 flex-col gap-1 @3xl:col-span-1 @3xl:col-start-2">
        <p className="label-mono text-muted-foreground flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 whitespace-nowrap @3xl:flex-nowrap @3xl:overflow-hidden">
          <span className="shrink-0">{sector}</span>
          {award.countries[0] === undefined ? null : (
            <>
              <Slash />
              <span className="inline-flex max-w-[40%] shrink-0 items-center gap-1.5">
                <CountryFlag
                  code={countryIso2(award.countries[0])}
                  className="h-2.5 w-3.5 shrink-0"
                />
                <span className="min-w-0 truncate">{countryList(locale, award.countries)}</span>
              </span>
            </>
          )}
          {award.projectId === null ? null : (
            <>
              <Slash />
              <Link
                href={routes.project(award.projectId)}
                className="text-foreground max-w-full min-w-12 truncate underline-offset-4 hover:underline"
              >
                <span className="sr-only">{t('item.project')}: </span>
                {award.projectName ?? award.projectId}
              </Link>
            </>
          )}
          {award.sourceUrl === null ? null : (
            <ExternalLink
              href={award.sourceUrl}
              title={t('item.source')}
              className="text-heading shrink-0 p-0.5"
            >
              <span className="sr-only">{t('item.source')}</span>
            </ExternalLink>
          )}
        </p>
        <h3 className="text-heading line-clamp-2 text-[0.9375rem] leading-snug font-semibold">
          <Link
            href={routes.tender(award.noticeId, award.title)}
            className="focus-visible:ring-ring rounded-sm underline-offset-4 outline-none hover:underline focus-visible:ring-2"
          >
            {award.title}
          </Link>
        </h3>
      </div>
      <Winner bidder={awarded[0]} others={Math.max(0, awarded.length - 1)} />
      <p className="col-start-2 row-start-2 flex flex-col items-end gap-0.5 text-right @3xl:col-start-4 @3xl:row-start-1">
        <span className="sr-only">{t('item.price')}: </span>
        {award.contractPrice === null ? (
          <span className="text-muted-foreground">—</span>
        ) : (
          <span className="text-heading inline-flex items-baseline gap-1.5">
            <span className="text-display text-[0.9375rem] leading-tight tabular-nums">
              {formatNumber(Math.round(award.contractPrice.amount), locale)}
            </span>
            <span className="label-mono text-muted-foreground">{award.contractPrice.currency}</span>
          </span>
        )}
        {award.contractDuration === null ? null : (
          <span className="label-mono text-muted-foreground line-clamp-1">
            {award.contractDuration}
          </span>
        )}
      </p>
    </>
  );
  const bidderCellPlace =
    'col-start-2 row-start-3 justify-self-end @3xl:col-start-5 @3xl:row-start-1';
  return (
    <article className="border-b">
      {bidders === 0 ? (
        <div className={ROW}>
          {cells}
          <p className={cn('text-muted-foreground text-sm', bidderCellPlace)}>
            <span className="sr-only">{t('item.bidders')}: </span>—
          </p>
        </div>
      ) : (
        <RowDisclosure
          className={ROW}
          toggleClassName={cn('-mr-2', bidderCellPlace)}
          title={breakdown.length === 0 ? undefined : breakdown.join(' / ')}
          toggle={
            <>
              <span className="text-display text-[0.9375rem] tabular-nums">
                {formatNumber(bidders, locale)}
              </span>
              <span className="label-mono text-muted-foreground @3xl:sr-only">
                {t('item.bidders')}
              </span>
              <span className="sr-only">{t('item.showBidders', { count: bidders })}</span>
            </>
          }
          panel={
            <div className={PANEL_INDENT}>
              <BidderGroups bidders={award.bidders} labels={labels} headingLevel={4} />
            </div>
          }
        >
          {cells}
        </RowDisclosure>
      )}
    </article>
  );
}
