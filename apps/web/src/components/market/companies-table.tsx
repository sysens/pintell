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
 * The competitor roster as a compact ledger, sortable by wins, latest win, USD
 * value and name: one line per company, the compared figures (wins, value) in
 * the wide face on the right. On a phone the country and latest win move under
 * the name, so those figures keep their columns.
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
    <div className="border-heading overflow-hidden border-t">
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
                <TableCell className="py-2.5 pl-4 whitespace-normal">
                  <span className="flex min-w-0 flex-col gap-0.5">
                    <Link
                      href={routes.company(company.slug)}
                      title={company.name}
                      className="text-heading focus-visible:ring-ring line-clamp-1 rounded-sm font-semibold underline-offset-4 outline-none hover:underline focus-visible:ring-2"
                    >
                      {company.name}
                    </Link>
                    <span className="label-mono text-muted-foreground flex flex-wrap gap-x-3 md:hidden">
                      {country === null ? null : <span>{country}</span>}
                      {latest === null ? null : (
                        <span className="sm:hidden">{t('latestShort', { date: latest })}</span>
                      )}
                    </span>
                  </span>
                </TableCell>
                <TableCell className="text-foreground hidden py-2.5 md:table-cell">
                  {country === null || company.country === null ? (
                    '—'
                  ) : (
                    <span className="inline-flex items-center gap-2">
                      <CountryFlag code={countryIso2(company.country)} className="h-3 w-4" />
                      {country}
                    </span>
                  )}
                </TableCell>
                <TableCell className="py-2.5 text-right">
                  <span className="text-display text-heading text-base tabular-nums">
                    {formatNumber(company.wins, locale)}
                  </span>
                </TableCell>
                <TableCell className="py-2.5 text-right">
                  {company.totalUsd === null ? (
                    <span className="text-muted-foreground">—</span>
                  ) : (
                    <span className="inline-flex flex-col items-end gap-0.5">
                      <span className="text-display text-heading text-[0.875rem] tabular-nums">
                        {formatNumber(company.totalUsd, locale)}
                      </span>
                      {company.usdAwards >= company.wins ? null : (
                        <span className="label-mono text-muted-foreground text-[0.625rem]">
                          {t('covers', {
                            usd: formatNumber(company.usdAwards, locale),
                            wins: formatNumber(company.wins, locale),
                          })}
                        </span>
                      )}
                    </span>
                  )}
                </TableCell>
                <TableCell className="label-mono text-muted-foreground hidden py-2.5 pr-4 whitespace-nowrap sm:table-cell">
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
