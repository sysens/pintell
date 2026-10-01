import type { AwardBidder, AwardFeedItem } from '@pintell/contracts';
import { Badge } from '@pintell/ui';
import { ChevronDownIcon, FolderIcon, LandmarkIcon } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';

import { ExternalLink } from '@/components/common/external-link';
import { RecordAvatar } from '@/components/market/record-avatar';
import { CountryFlag } from '@/components/tenders/country-flag';
import { Link } from '@/i18n/navigation';
import { formatCalendarDate } from '@/lib/format/dates';
import { formatMoney, formatNumber } from '@/lib/format/numbers';
import { countryList, upstreamLabel } from '@/lib/i18n/upstream';
import { routes } from '@/lib/routes';
import { countryIso2 } from '@/lib/tenders/country-codes';

import { BidderGroups, useBidderLabels } from './bidder-groups';

function Winner({ bidder, others }: { bidder: AwardBidder | undefined; others: number }) {
  const t = useTranslations('webAwards.item');
  const locale = useLocale();
  if (bidder === undefined) {
    return <span className="text-muted-foreground">{t('noWinner')}</span>;
  }
  return (
    <span className="flex min-w-0 items-start gap-2.5">
      <RecordAvatar name={bidder.name} size="sm" />
      <span className="flex min-w-0 flex-col gap-0.5">
        {bidder.companySlug === null ? (
          <span className="text-heading line-clamp-2 font-semibold">{bidder.name}</span>
        ) : (
          <Link
            href={routes.company(bidder.companySlug)}
            className="text-foreground line-clamp-2 font-semibold underline-offset-2 hover:underline"
          >
            {bidder.name}
          </Link>
        )}
        <span className="text-muted-foreground flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
          {bidder.country === null ? null : (
            <span className="inline-flex items-center gap-1.5">
              <CountryFlag code={countryIso2(bidder.country)} className="h-3 w-4" />
              {upstreamLabel(locale, 'country', bidder.country)}
            </span>
          )}
          {bidder.jvMembers.length > 1 ? (
            <Badge variant="invert-light" size="sm">
              {t('jvBadge')}
            </Badge>
          ) : null}
          {others > 0 ? <span>{t('moreWinners', { count: others })}</span> : null}
        </span>
      </span>
    </span>
  );
}

/**
 * One finished contract as a row: the contract, who won, the price in its own
 * currency, when, and how many bidders the notice names. The full bidder lists
 * (evaluated and rejected, with prices and reasons) open below on demand.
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
      : `${enums(`categoryShort.${award.category}`)} · ${enums(`subcategoryShort.${award.subcategory}`)}`;
  const breakdown = [
    evaluated.length > 0 ? t('item.evaluatedCount', { count: evaluated.length }) : null,
    rejected.length > 0 ? t('item.rejectedCount', { count: rejected.length }) : null,
  ].filter((part) => part !== null);
  return (
    <article className="bg-card text-card-foreground hover:border-border-strong rounded-lg border transition-colors duration-150">
      <div className="grid gap-4 p-4 md:grid-cols-[minmax(0,1fr)_14rem] md:gap-6">
        <div className="flex min-w-0 flex-col gap-2">
          <h3 className="text-heading text-[0.9375rem] leading-snug font-semibold">
            <Link
              href={routes.tender(award.noticeId, award.title)}
              className="focus-visible:ring-ring rounded-sm outline-none hover:underline focus-visible:ring-2"
            >
              {award.title}
            </Link>
          </h3>
          <p className="text-muted-foreground flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
            <span className="inline-flex items-center gap-1.5">
              <FolderIcon aria-hidden="true" className="size-3.5 shrink-0" />
              {sector}
            </span>
            {award.countries[0] === undefined ? null : (
              <span className="inline-flex items-center gap-1.5">
                <CountryFlag code={countryIso2(award.countries[0])} className="h-3 w-4" />
                {countryList(locale, award.countries)}
              </span>
            )}
            {award.projectId === null ? null : (
              <span className="inline-flex min-w-0 items-center gap-1.5">
                <LandmarkIcon aria-hidden="true" className="size-3.5 shrink-0" />
                <span className="sr-only">{t('item.project')}: </span>
                <Link
                  href={routes.project(award.projectId)}
                  className="text-foreground line-clamp-1 underline-offset-2 hover:underline"
                >
                  {award.projectName ?? award.projectId}
                </Link>
              </span>
            )}
            {award.sourceUrl === null ? null : (
              <ExternalLink href={award.sourceUrl} className="text-xs font-medium">
                {t('item.source')}
              </ExternalLink>
            )}
          </p>
          <div className="mt-1 flex flex-col gap-1.5 text-sm">
            <p className="text-muted-foreground text-xs font-semibold tracking-[0.04em] uppercase">
              {t('groups.awarded')}
            </p>
            <Winner bidder={awarded[0]} others={Math.max(0, awarded.length - 1)} />
          </div>
        </div>
        <dl className="grid grid-cols-2 gap-x-4 gap-y-3 border-t pt-3 text-sm sm:grid-cols-3 md:grid-cols-1 md:content-start md:border-t-0 md:border-l md:pt-0 md:pl-6">
          <div className="col-span-2 flex flex-col gap-0.5 sm:col-span-1">
            <dt className="text-muted-foreground text-xs font-medium">{t('item.price')}</dt>
            <dd className="text-heading text-base font-semibold tabular-nums">
              {award.contractPrice === null ? '—' : formatMoney(award.contractPrice, locale)}
              {award.contractDuration === null ? null : (
                <span className="text-muted-foreground block text-xs font-normal">
                  {award.contractDuration}
                </span>
              )}
            </dd>
          </div>
          <div className="flex flex-col gap-0.5">
            <dt className="text-muted-foreground text-xs font-medium">{t('item.date')}</dt>
            <dd className="tabular-nums">
              {award.awardDate === null ? '—' : formatCalendarDate(award.awardDate, locale)}
            </dd>
          </div>
          <div className="flex flex-col gap-0.5">
            <dt className="text-muted-foreground text-xs font-medium">{t('item.bidders')}</dt>
            <dd>
              <span className="text-heading font-semibold tabular-nums">
                {formatNumber(bidders, locale)}
              </span>
              {breakdown.length === 0 ? null : (
                <span className="text-muted-foreground text-xs"> · {breakdown.join(' · ')}</span>
              )}
            </dd>
          </div>
        </dl>
      </div>
      {bidders === 0 ? null : (
        <details className="group border-t">
          <summary className="text-foreground focus-visible:ring-ring flex min-h-11 cursor-pointer list-none items-center gap-1.5 rounded-b-lg px-4 text-xs font-semibold underline-offset-2 outline-none select-none focus-visible:ring-2 focus-visible:ring-inset sm:min-h-9 [&::-webkit-details-marker]:hidden">
            <ChevronDownIcon
              aria-hidden="true"
              className="size-4 transition-transform duration-150 group-open:rotate-180"
            />
            {t('item.showBidders', { count: bidders })}
          </summary>
          <div className="bg-subtle border-t px-4 py-4">
            <BidderGroups bidders={award.bidders} labels={labels} headingLevel={4} />
          </div>
        </details>
      )}
    </article>
  );
}
