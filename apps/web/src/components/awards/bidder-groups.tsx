import type { AwardBidder, AwardBidders, BidderRole } from '@pintell/contracts';
import { Badge, type BadgeVariant } from '@pintell/ui';
import { CircleSlashIcon, ScaleIcon, TrophyIcon, type LucideIcon } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useId } from 'react';

import { ExternalLink } from '@/components/common/external-link';
import { Link } from '@/i18n/navigation';
import { formatMoney } from '@/lib/format/numbers';
import { upstreamLabel } from '@/lib/i18n/upstream';
import { routes } from '@/lib/routes';

const ROLES: readonly BidderRole[] = ['awarded', 'evaluated', 'rejected'];

/** The role is named in text on every badge; the tone and icon only repeat it. */
const TONE: Readonly<Record<BidderRole, { variant: BadgeVariant; icon: LucideIcon }>> = {
  awarded: { variant: 'success-light', icon: TrophyIcon },
  evaluated: { variant: 'info-light', icon: ScaleIcon },
  rejected: { variant: 'destructive-light', icon: CircleSlashIcon },
};

export interface BidderGroupLabels {
  groups: Readonly<Record<BidderRole, string>>;
  reason: (reason: string) => string;
  jv: (members: string) => string;
  bidPrice: (price: string) => string;
  evaluatedPrice: (price: string) => string;
  website: string;
  websiteNote: string;
  noBidders: string;
}

function BidderEntry({ bidder, labels }: { bidder: AwardBidder; labels: BidderGroupLabels }) {
  const locale = useLocale();
  const prices = [
    bidder.bidPrice === null ? null : labels.bidPrice(formatMoney(bidder.bidPrice, locale)),
    bidder.evaluatedPrice === null
      ? null
      : labels.evaluatedPrice(formatMoney(bidder.evaluatedPrice, locale)),
  ].filter((part) => part !== null);
  return (
    <li className="grid gap-1 px-3 py-2.5 text-sm sm:grid-cols-[minmax(0,1fr)_auto] sm:gap-x-6">
      <div className="flex min-w-0 flex-col gap-0.5">
        <span className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
          {bidder.companySlug === null ? (
            <span className="text-heading font-semibold">{bidder.name}</span>
          ) : (
            <Link
              href={routes.company(bidder.companySlug)}
              className="text-foreground font-semibold underline-offset-2 hover:underline"
            >
              {bidder.name}
            </Link>
          )}
          {bidder.country === null ? null : (
            <span className="text-muted-foreground text-xs">
              {upstreamLabel(locale, 'country', bidder.country)}
            </span>
          )}
          {bidder.website === null ? null : (
            <ExternalLink href={bidder.website} className="text-xs font-medium">
              {labels.website}
            </ExternalLink>
          )}
        </span>
        {bidder.jvMembers.length > 1 ? (
          <span className="text-muted-foreground text-xs">
            {labels.jv(bidder.jvMembers.join(', '))}
          </span>
        ) : null}
        {bidder.reason === null ? null : (
          <span className="text-foreground text-xs">{labels.reason(bidder.reason)}</span>
        )}
      </div>
      {prices.length === 0 ? null : (
        <div className="text-muted-foreground flex flex-col text-xs tabular-nums sm:items-end sm:text-right">
          {prices.map((price) => (
            <span key={price}>{price}</span>
          ))}
        </div>
      )}
    </li>
  );
}

function BidderGroup({
  role,
  bidders,
  labels,
  headingLevel,
}: {
  role: BidderRole;
  bidders: readonly AwardBidder[];
  labels: BidderGroupLabels;
  headingLevel: 3 | 4;
}) {
  const id = useId();
  const Heading = headingLevel === 3 ? 'h3' : 'h4';
  const { variant, icon: Icon } = TONE[role];
  return (
    <section aria-labelledby={id} className="flex flex-col gap-2">
      <Heading id={id} className="flex items-center gap-2">
        <Badge variant={variant} size="lg">
          <Icon aria-hidden="true" />
          {labels.groups[role]}
        </Badge>
        <span className="text-muted-foreground text-xs font-medium tabular-nums">
          {bidders.length}
        </span>
      </Heading>
      <ul className="bg-card divide-y rounded-md border">
        {bidders.map((bidder, index) => (
          <BidderEntry key={`${bidder.name}-${String(index)}`} bidder={bidder} labels={labels} />
        ))}
      </ul>
    </section>
  );
}

/**
 * The three bidder lists of an award, never merged: losing on price and being
 * ruled non-responsive are different facts about a competitor. Empty groups
 * are left out.
 */
export function BidderGroups({
  bidders,
  labels,
  headingLevel = 3,
}: {
  bidders: AwardBidders;
  labels: BidderGroupLabels;
  /** Level of the group headings within the page outline. */
  headingLevel?: 3 | 4;
}) {
  const groups = ROLES.filter((role) => bidders[role].length > 0);
  if (groups.length === 0) {
    return <p className="text-muted-foreground text-sm">{labels.noBidders}</p>;
  }
  const hasWebsite = bidders.awarded.some((bidder) => bidder.website !== null);
  return (
    <div className="flex flex-col gap-4">
      {groups.map((role) => (
        <BidderGroup
          key={role}
          role={role}
          bidders={bidders[role]}
          labels={labels}
          headingLevel={headingLevel}
        />
      ))}
      {hasWebsite ? <p className="text-muted-foreground text-xs">{labels.websiteNote}</p> : null}
    </div>
  );
}

/** The bidder-group labels from one of the award message groups. */
export function useBidderLabels(
  namespace: 'webTenders.award' | 'webAwards.item',
): BidderGroupLabels {
  const award = useTranslations('webTenders.award');
  const feed = useTranslations('webAwards');
  const fromFeed = namespace === 'webAwards.item';
  return {
    groups: fromFeed
      ? {
          awarded: feed('groups.awarded'),
          evaluated: feed('groups.evaluated'),
          rejected: feed('groups.rejected'),
        }
      : { awarded: award('awarded'), evaluated: award('evaluated'), rejected: award('rejected') },
    reason: (reason) => (fromFeed ? feed('item.reason', { reason }) : award('reason', { reason })),
    jv: (members) => (fromFeed ? feed('item.jv', { members }) : award('jv', { members })),
    bidPrice: (price) =>
      fromFeed ? feed('item.bidPrice', { price }) : `${award('bidPrice')}: ${price}`,
    evaluatedPrice: (price) =>
      fromFeed ? feed('item.evaluatedPrice', { price }) : `${award('evaluatedPrice')}: ${price}`,
    website: award('website'),
    websiteNote: award('websiteNote'),
    noBidders: fromFeed ? feed('item.noBidders') : award('noBidders'),
  };
}
