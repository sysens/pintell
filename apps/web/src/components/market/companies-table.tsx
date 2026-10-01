import type { CompanyRow, CompanySort } from '@pintell/contracts';
import type { Locale } from '@pintell/i18n';
import {
  cn,
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@pintell/ui';
import { ArrowDownIcon } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import type { ReactNode } from 'react';

import { CountryFlag } from '@/components/tenders/country-flag';
import { Link } from '@/i18n/navigation';
import { formatCalendarDate } from '@/lib/format/dates';
import { formatNumber } from '@/lib/format/numbers';
import { upstreamLabel } from '@/lib/i18n/upstream';
import { companiesHref, type CompanyQuery } from '@/lib/market/query';
import { routes } from '@/lib/routes';
import { countryIso2 } from '@/lib/tenders/country-codes';

import { RecordAvatar } from './record-avatar';

/**
 * The USD figure with how many of the company's wins it covers, when it does
 * not cover all of them: a sum of dollar contracts is not total revenue.
 */
export function usdValue(
  company: CompanyRow,
  locale: Locale,
  covers: (usd: string, wins: string) => string,
): ReactNode {
  if (company.totalUsd === null) {
    return '—';
  }
  const figure = formatNumber(company.totalUsd, locale);
  if (company.usdAwards >= company.wins) {
    return figure;
  }
  return (
    <>
      {figure}
      <span className="text-muted-foreground block text-xs font-normal">
        {covers(formatNumber(company.usdAwards, locale), formatNumber(company.wins, locale))}
      </span>
    </>
  );
}

function SortHeader({
  sort,
  query,
  children,
  className,
}: {
  sort: CompanySort;
  query: CompanyQuery;
  children: ReactNode;
  className?: string;
}) {
  const active = query.sort === sort;
  return (
    <TableHead
      aria-sort={active ? (sort === 'name' ? 'ascending' : 'descending') : 'none'}
      className={className}
    >
      <Link
        href={companiesHref({ ...query, sort, page: 1 })}
        scroll={false}
        className={cn(
          'focus-visible:ring-ring inline-flex items-center gap-1 rounded-sm outline-none hover:underline focus-visible:ring-2',
          active ? 'text-heading' : 'text-foreground underline-offset-2',
        )}
      >
        {children}
        {active ? (
          <ArrowDownIcon
            aria-hidden="true"
            className={cn('size-3.5', sort === 'name' && 'rotate-180')}
          />
        ) : null}
      </Link>
    </TableHead>
  );
}

/**
 * The competitor roster: sortable by wins, latest win, USD value and name.
 * On a phone the country and latest win move under the name, so the figures
 * that are compared (wins, value) keep their columns.
 */
export function CompaniesTable({
  companies,
  query,
}: {
  companies: readonly CompanyRow[];
  query: CompanyQuery;
}) {
  const locale = useLocale();
  const t = useTranslations('webCompanies.roster');
  return (
    <div className="bg-card overflow-hidden rounded-lg border">
      <Table>
        <TableCaption className="sr-only">{t('caption')}</TableCaption>
        <TableHeader>
          <TableRow>
            <SortHeader sort="name" query={query} className="pl-4">
              {t('company')}
            </SortHeader>
            <TableHead className="hidden md:table-cell">{t('countryColumn')}</TableHead>
            <SortHeader sort="wins" query={query} className="text-right">
              {t('wins')}
            </SortHeader>
            <SortHeader sort="value" query={query} className="text-right">
              {t('value')}
            </SortHeader>
            <SortHeader sort="latest" query={query} className="hidden pr-4 sm:table-cell">
              {t('latest')}
            </SortHeader>
          </TableRow>
        </TableHeader>
        <TableBody>
          {companies.map((company) => {
            const country =
              company.country === null ? null : upstreamLabel(locale, 'country', company.country);
            const latest =
              company.latestAwardDate === null
                ? null
                : formatCalendarDate(company.latestAwardDate, locale);
            return (
              <TableRow key={company.slug}>
                <TableCell className="py-3 pl-4 whitespace-normal">
                  <span className="flex min-w-0 items-center gap-3">
                    <RecordAvatar name={company.name} size="md" className="max-sm:hidden" />
                    <span className="flex min-w-0 flex-col gap-0.5">
                      <Link
                        href={routes.company(company.slug)}
                        className="text-foreground focus-visible:ring-ring line-clamp-2 rounded-sm font-semibold underline-offset-2 outline-none hover:underline focus-visible:ring-2"
                      >
                        {company.name}
                      </Link>
                      <span className="text-muted-foreground flex flex-wrap gap-x-3 text-xs md:hidden">
                        {country === null ? null : <span>{country}</span>}
                        {latest === null ? null : (
                          <span className="sm:hidden">{t('latestShort', { date: latest })}</span>
                        )}
                      </span>
                    </span>
                  </span>
                </TableCell>
                <TableCell className="text-muted-foreground hidden md:table-cell">
                  {country === null || company.country === null ? (
                    '—'
                  ) : (
                    <span className="inline-flex items-center gap-2">
                      <CountryFlag code={countryIso2(company.country)} />
                      {country}
                    </span>
                  )}
                </TableCell>
                <TableCell className="text-heading text-right font-semibold tabular-nums">
                  {formatNumber(company.wins, locale)}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {usdValue(company, locale, (usd, wins) => t('covers', { usd, wins }))}
                </TableCell>
                <TableCell className="hidden pr-4 tabular-nums sm:table-cell">
                  {latest ?? '—'}
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}
