import { getMessages } from '@pintell/i18n';
import { Badge, Button } from '@pintell/ui';
import {
  BanknoteIcon,
  CalendarCheckIcon,
  CalendarIcon,
  GlobeIcon,
  MapPinIcon,
  SearchIcon,
  TrophyIcon,
} from 'lucide-react';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { ExternalLink } from '@/components/common/external-link';
import { MembersOnly } from '@/components/common/members-only';
import { Container } from '@/components/layout/container';
import { CompanyAwards } from '@/components/market/company-awards';
import { usdValue } from '@/components/market/companies-table';
import { CompanyRadarPanel } from '@/components/market/company-radar';
import { DetailSection } from '@/components/market/detail-section';
import { RecordAvatar } from '@/components/market/record-avatar';
import { RecordHeader } from '@/components/market/record-header';
import { TallyList } from '@/components/market/tally-card';
import { CountryFlag } from '@/components/tenders/country-flag';
import { withLocale } from '@/i18n/locale-path';
import { Link } from '@/i18n/navigation';
import { resolveLocale } from '@/i18n/params';
import { formatCalendarDate } from '@/lib/format/dates';
import { formatNumber } from '@/lib/format/numbers';
import { upstreamLabel } from '@/lib/i18n/upstream';
import { loadCompany, loadCompanyRadar } from '@/lib/market/load';
import { awardsHref, companyHref, parseCompanyAwardsQuery } from '@/lib/market/query';
import { routes } from '@/lib/routes';
import { pageMetadata } from '@/lib/seo/metadata';
import { countryIso2 } from '@/lib/tenders/country-codes';

type Props = PageProps<'/[locale]/companies/[slug]'>;

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const locale = await resolveLocale(params);
  const { slug } = await params;
  const query = parseCompanyAwardsQuery(await searchParams);
  const result = await loadCompany(slug, query.role, query.page);
  const t = await getTranslations({ locale, namespace: 'webCompanies' });
  if (!result.ok) {
    return pageMetadata({
      locale,
      path: routes.company(slug),
      title: t('roster.title'),
      description: t('roster.metaDescription'),
      noIndex: true,
    });
  }
  const { company } = result.data;
  return pageMetadata({
    locale,
    path: routes.company(slug),
    title: company.name,
    description: t('company.metaDescription', { name: company.name, count: company.wins }),
    noIndex: query.role !== undefined || query.page > 1,
  });
}

export default async function CompanyPage({ params, searchParams }: Props) {
  const locale = await resolveLocale(params);
  const { slug } = await params;
  const query = parseCompanyAwardsQuery(await searchParams);
  const result = await loadCompany(slug, query.role, query.page);
  const t = await getTranslations('webCompanies');
  if (!result.ok) {
    return (
      <div className="bg-canvas flex-1">
        <Container className="py-8">
          <MembersOnly
            access={result.access}
            returnTo={withLocale(companyHref(slug, query), locale)}
          />
        </Container>
      </div>
    );
  }
  const { company, byCategory, byCountry, byRole, awards } = result.data;
  const radar = await loadCompanyRadar(slug);
  const { enums } = getMessages(locale);
  const date = (value: string | null) =>
    value === null ? null : formatCalendarDate(value, locale);
  const country =
    company.country === null ? null : upstreamLabel(locale, 'country', company.country);
  const tallies = [
    {
      id: 'role',
      title: t('company.byRole'),
      rows: byRole.map((bucket) => ({
        key: bucket.value,
        label: enums.bidderRole[bucket.value],
        count: bucket.count,
      })),
    },
    {
      id: 'category',
      title: t('company.byCategory'),
      rows: byCategory.map((bucket) => ({
        key: bucket.value,
        label: enums.category[bucket.value],
        count: bucket.count,
      })),
    },
    {
      id: 'country',
      title: t('company.byCountry'),
      rows: byCountry.map((bucket) => ({
        key: bucket.value,
        label: upstreamLabel(locale, 'country', bucket.value),
        count: bucket.count,
      })),
    },
  ].filter((tally) => tally.rows.length > 0);
  return (
    <>
      <RecordHeader
        tone="stage"
        capitals={false}
        title={company.name}
        eyebrow={t('company.eyebrow')}
        media={<RecordAvatar name={company.name} size="xl" />}
        crumbs={[
          { href: routes.companies, label: t('company.breadcrumb') },
          { label: company.name },
        ]}
        meta={
          country === null ? undefined : (
            <Badge variant="outline" size="lg" radius="full" className="text-foreground">
              {company.country === null ? null : (
                <CountryFlag code={countryIso2(company.country)} className="h-3 w-4" />
              )}
              {country}
            </Badge>
          )
        }
        actions={
          <Button asChild className="max-sm:h-11 max-sm:w-full">
            <Link href={awardsHref({ q: company.name.slice(0, 200), page: 1 })}>
              <SearchIcon aria-hidden="true" />
              {t('company.inFeed')}
            </Link>
          </Button>
        }
        factsLabel={t('company.facts')}
        facts={[
          {
            id: 'wins',
            label: t('company.wins'),
            icon: <TrophyIcon aria-hidden="true" />,
            value: <span className="tabular-nums">{formatNumber(company.wins, locale)}</span>,
          },
          {
            id: 'value',
            label: t('company.value'),
            icon: <BanknoteIcon aria-hidden="true" />,
            value:
              company.totalUsd === null ? null : (
                <span className="tabular-nums">
                  {usdValue(company, locale, (usd, wins) => t('roster.covers', { usd, wins }))}
                </span>
              ),
          },
          {
            id: 'first',
            label: t('company.firstWin'),
            icon: <CalendarIcon aria-hidden="true" />,
            value: date(company.firstAwardDate),
          },
          {
            id: 'latest',
            label: t('company.latestWin'),
            icon: <CalendarCheckIcon aria-hidden="true" />,
            value: date(company.latestAwardDate),
          },
        ]}
      />
      <div className="bg-background flex-1">
        <Container className="flex flex-col gap-5 pb-12 sm:pb-16">
          <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
            <div className="flex min-w-0 flex-col gap-5">
              <CompanyAwards slug={slug} awards={awards} query={query} />
              {radar === null ? null : <CompanyRadarPanel radar={radar} />}
              {tallies.length === 0 ? null : (
                <DetailSection title={t('company.profileTitle')}>
                  <div className="grid gap-6 md:grid-cols-3">
                    {tallies.map((tally) => (
                      <TallyList
                        key={tally.id}
                        title={tally.title}
                        rows={tally.rows}
                        locale={locale}
                      />
                    ))}
                  </div>
                </DetailSection>
              )}
            </div>
            <aside className="flex flex-col gap-5 lg:sticky lg:top-20">
              <DetailSection title={t('company.contactTitle')}>
                <dl className="flex flex-col gap-3 text-sm">
                  <div className="flex items-start gap-2.5">
                    <MapPinIcon
                      aria-hidden="true"
                      className="text-muted-foreground mt-0.5 size-4"
                    />
                    <div className="flex min-w-0 flex-col">
                      <dt className="text-muted-foreground text-xs">{t('company.country')}</dt>
                      <dd>{country ?? '—'}</dd>
                    </div>
                  </div>
                  <div className="flex items-start gap-2.5">
                    <GlobeIcon aria-hidden="true" className="text-muted-foreground mt-0.5 size-4" />
                    <div className="flex min-w-0 flex-col gap-1">
                      <dt className="text-muted-foreground text-xs">{t('company.website')}</dt>
                      <dd className="flex flex-col gap-1">
                        {company.website === null ? (
                          t('company.noWebsite')
                        ) : (
                          <>
                            <ExternalLink href={company.website} className="break-all">
                              {company.website.replace(/^https?:\/\//, '')}
                            </ExternalLink>
                            <span className="text-muted-foreground text-xs">
                              {t('company.websiteNote')}
                            </span>
                          </>
                        )}
                      </dd>
                    </div>
                  </div>
                </dl>
              </DetailSection>
            </aside>
          </div>
        </Container>
      </div>
    </>
  );
}
