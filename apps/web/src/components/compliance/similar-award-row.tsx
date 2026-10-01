'use client';

import type { AwardBidder, BidderRole, SimilarAward } from '@pintell/contracts';
import { Badge } from '@pintell/ui';
import { BookOpenTextIcon } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { Fragment } from 'react';

import { ExternalLink } from '@/components/common/external-link';
import { Link } from '@/i18n/navigation';
import type { DockedCitation } from '@/lib/citations/dock-store';
import { awardPassage } from '@/lib/compliance/award-passage';
import { formatCalendarDate } from '@/lib/format/dates';
import { formatMoney, formatPercent } from '@/lib/format/numbers';
import { useUpstreamLabel } from '@/lib/i18n/use-upstream-label';
import { routes } from '@/lib/routes';

/** A company on the award, linked to its roster page when its name could be keyed. */
function Company({ bidder, strong }: { bidder: AwardBidder; strong: boolean }) {
  const name = strong ? <strong>{bidder.name}</strong> : bidder.name;
  return bidder.companySlug === null ? (
    name
  ) : (
    <Link href={routes.company(bidder.companySlug)} className="text-link hover:underline">
      {name}
    </Link>
  );
}

/**
 * One comparable award. The winner leads; the sentence the match was made on
 * is the part a reader can judge, so it opens in its own notice; the others
 * in the room follow with their role, and the upstream page, when the notice
 * has one, closes the row.
 */
export function SimilarAwardRow({
  award,
  onOpenPassage,
}: {
  award: SimilarAward;
  onOpenPassage: (passage: DockedCitation) => void;
}) {
  const t = useTranslations('webCompliance.similar');
  const roles = useTranslations('enums.bidderRole');
  const locale = useLocale();
  const country = useUpstreamLabel('country');
  const winners = award.bidders.awarded;
  const others: { bidder: AwardBidder; role: BidderRole }[] = [
    ...award.bidders.evaluated.map((bidder) => ({ bidder, role: 'evaluated' as const })),
    ...award.bidders.rejected.map((bidder) => ({ bidder, role: 'rejected' as const })),
  ];
  const passage = awardPassage(award);
  const quote = (
    <>
      <span className="text-muted-foreground flex items-center gap-1 text-[0.6875rem] font-semibold">
        {passage === null ? null : <BookOpenTextIcon aria-hidden="true" className="size-3" />}
        {t('passage')}
      </span>
      <span className="line-clamp-3">{award.matchPassage}</span>
    </>
  );
  return (
    <li className="flex flex-col gap-1.5 border-b pb-3 last:border-b-0 last:pb-0">
      <div className="flex items-start justify-between gap-2">
        <p className="text-sm">
          {winners.length === 0 ? (
            <span className="text-muted-foreground">{t('noWinner')}</span>
          ) : (
            winners.map((winner, index) => (
              <Fragment key={`${winner.name}-${String(index)}`}>
                {index > 0 ? ' + ' : null}
                <Company bidder={winner} strong />
              </Fragment>
            ))
          )}
        </p>
        <Badge variant="info" className="shrink-0" title={t('similarityHint')}>
          {t('similarity', { share: formatPercent(award.matchScore, locale) })}
        </Badge>
      </div>
      <Link
        href={routes.tender(award.noticeId, award.title)}
        className="text-link text-sm font-semibold hover:underline"
      >
        {award.title}
      </Link>
      <p className="text-muted-foreground flex flex-wrap gap-x-3 text-xs">
        {award.countries.length === 0 ? null : (
          <span>{award.countries.map(country).join(', ')}</span>
        )}
        {award.awardDate === null ? null : (
          <span>{formatCalendarDate(award.awardDate, locale)}</span>
        )}
        {award.contractPrice === null ? null : (
          <span className="text-foreground font-semibold">
            {formatMoney(award.contractPrice, locale)}
          </span>
        )}
      </p>
      {passage === null ? (
        <blockquote className="bg-subtle border-sky/40 rounded-r-md border-l-2 px-2 py-1 text-xs">
          {quote}
        </blockquote>
      ) : (
        <button
          type="button"
          title={t('openPassage')}
          onClick={() => {
            onOpenPassage(passage);
          }}
          className="bg-subtle border-sky/40 hover:border-sky focus-visible:ring-ring flex flex-col rounded-r-md border-l-2 px-2 py-1 text-left text-xs outline-none focus-visible:ring-2"
        >
          {quote}
        </button>
      )}
      {others.length === 0 ? null : (
        <p className="text-muted-foreground text-xs">
          <span className="font-semibold">{t('alsoBid')} </span>
          {others.map(({ bidder, role }, index) => (
            <Fragment key={`${role}-${bidder.name}-${String(index)}`}>
              {index > 0 ? ', ' : null}
              <Company bidder={bidder} strong={false} /> ({roles(role).toLowerCase()})
            </Fragment>
          ))}
        </p>
      )}
      {award.sourceUrl === null ? null : (
        <ExternalLink href={award.sourceUrl} className="w-fit text-xs">
          {t('openUpstream')}
        </ExternalLink>
      )}
    </li>
  );
}
