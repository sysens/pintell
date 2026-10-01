import { BIDDER_ROLES, MAX_PAGE, type BidderRole, type CompanyDetail } from '@pintell/contracts';
import {
  Badge,
  cn,
  Timeline,
  TimelineContent,
  TimelineDate,
  TimelineHeader,
  TimelineIndicator,
  TimelineItem,
  TimelineSeparator,
  TimelineTitle,
  type BadgeVariant,
} from '@pintell/ui';
import { useLocale, useTranslations } from 'next-intl';

import { ListPagination } from '@/components/common/list-pagination';
import { Link } from '@/i18n/navigation';
import { formatCalendarDate } from '@/lib/format/dates';
import { formatMoney } from '@/lib/format/numbers';
import { countryList } from '@/lib/i18n/upstream';
import { companyHref, type CompanyAwardsQuery } from '@/lib/market/query';
import { routes } from '@/lib/routes';

import { DetailSection } from './detail-section';
import { SegmentedLinks } from './list-toolbar';

/** The role is always written on the badge; tone and the timeline mark only repeat it. */
const ROLE_TONE: Readonly<Record<BidderRole, { badge: BadgeVariant; mark: string }>> = {
  awarded: { badge: 'success-light', mark: 'border-success bg-success/15' },
  evaluated: { badge: 'info-light', mark: 'border-info bg-info/15' },
  rejected: { badge: 'destructive-light', mark: 'border-destructive bg-destructive/15' },
};

/**
 * The awards a company appears on as a ReUI Timeline, newest first as the API
 * orders them, filterable by the role it held, with pages. Undated awards
 * stay in the list with a dash rather than a guessed date.
 */
export function CompanyAwards({
  slug,
  awards,
  query,
}: {
  slug: string;
  awards: CompanyDetail['awards'];
  query: CompanyAwardsQuery;
}) {
  const locale = useLocale();
  const t = useTranslations('webCompanies.company');
  const enums = useTranslations('enums');
  return (
    <DetailSection
      title={t('awardsTitle')}
      description={t('awardsLead', { count: awards.total })}
      action={
        <SegmentedLinks
          label={t('roleFilter')}
          options={[undefined, ...BIDDER_ROLES].map((role) => ({
            key: role ?? 'all',
            label: role === undefined ? t('roleAll') : enums(`bidderRole.${role}`),
            href: companyHref(slug, { role, page: 1 }),
            active: query.role === role,
          }))}
        />
      }
    >
      {awards.items.length === 0 ? (
        <p className="text-muted-foreground text-sm">{t('noAwards')}</p>
      ) : (
        <Timeline defaultValue={0} role="list" className="pl-1">
          {awards.items.map((award, index) => {
            const tone = ROLE_TONE[award.role];
            const place = [
              countryList(locale, award.countries),
              enums(`category.${award.category}`),
            ].filter((part) => part !== '');
            return (
              <TimelineItem
                key={`${award.noticeId}-${award.role}`}
                step={index + 1}
                role="listitem"
                className="group-data-[orientation=vertical]/timeline:ms-7"
              >
                <TimelineHeader>
                  <TimelineSeparator className="bg-border group-data-[orientation=vertical]/timeline:-left-5" />
                  <TimelineDate className="tabular-nums">
                    {award.awardDate === null ? '—' : formatCalendarDate(award.awardDate, locale)}
                  </TimelineDate>
                  <TimelineIndicator
                    className={cn(
                      'top-0.5 size-3 border-2 group-data-[orientation=vertical]/timeline:-left-5',
                      tone.mark,
                    )}
                  />
                </TimelineHeader>
                <TimelineContent className="flex flex-col gap-1.5 pb-1 sm:flex-row sm:items-start sm:justify-between sm:gap-6">
                  <div className="flex min-w-0 flex-col gap-1">
                    <TimelineTitle className="text-sm leading-snug font-semibold">
                      <Link
                        href={routes.tender(award.noticeId, award.title)}
                        className="text-foreground underline-offset-2 hover:underline"
                      >
                        {award.title}
                      </Link>
                    </TimelineTitle>
                    <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                      <Badge variant={tone.badge}>{enums(`bidderRole.${award.role}`)}</Badge>
                      <span>{place.join(' · ')}</span>
                    </p>
                    {award.jvPartners.length === 0 ? null : (
                      <p className="text-xs">
                        {t('jvPartners', { partners: award.jvPartners.join(', ') })}
                      </p>
                    )}
                  </div>
                  <p className="text-heading shrink-0 text-sm font-semibold tabular-nums sm:text-right">
                    <span className="sr-only">{t('price')}: </span>
                    {award.contractPrice === null ? '—' : formatMoney(award.contractPrice, locale)}
                  </p>
                </TimelineContent>
              </TimelineItem>
            );
          })}
        </Timeline>
      )}
      {awards.total > awards.pageSize ? (
        <ListPagination
          page={awards.page}
          totalPages={Math.min(Math.ceil(awards.total / awards.pageSize), MAX_PAGE)}
          href={(page) => companyHref(slug, { ...query, page })}
        />
      ) : null}
    </DetailSection>
  );
}
