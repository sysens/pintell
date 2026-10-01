import { COMPANY_SORTS, TENDER_CATEGORIES, type TenderFacets } from '@pintell/contracts';
import { FilterChips, type FilterChip } from '@pintell/ui';
import { useLocale, useTranslations } from 'next-intl';

import { Link } from '@/i18n/navigation';
import { upstreamLabel } from '@/lib/i18n/upstream';
import { companiesHref, type CompanyQuery } from '@/lib/market/query';

import { FacetLinkGroup, FacetPanel } from './facet-links';
import { SegmentedLinks } from './list-toolbar';

const CATEGORIES = TENDER_CATEGORIES.filter((category) => category !== 'unknown');

/** The roster's filters: the country a company won in and the sector of its contracts. */
export function CompanyFilters({
  query,
  facets,
}: {
  query: CompanyQuery;
  facets: TenderFacets | null;
}) {
  const t = useTranslations('webCompanies.roster');
  const enums = useTranslations('enums');
  const locale = useLocale();
  const countries = (facets?.countries ?? []).filter((bucket) => bucket.count > 0);
  const filtered = query.country !== undefined || query.category !== undefined;
  return (
    <FacetPanel
      title={t('filters')}
      clear={
        filtered
          ? { label: t('reset'), href: companiesHref({ q: query.q, sort: query.sort, page: 1 }) }
          : null
      }
    >
      <FacetLinkGroup
        title={t('country')}
        options={[
          {
            key: 'any',
            label: t('countryAny'),
            href: companiesHref({ ...query, country: undefined, page: 1 }),
            active: query.country === undefined,
          },
          ...countries.map((bucket) => ({
            key: bucket.value,
            label: upstreamLabel(locale, 'country', bucket.value),
            href: companiesHref({ ...query, country: bucket.value, page: 1 }),
            active: query.country === bucket.value,
          })),
        ]}
      />
      <FacetLinkGroup
        title={t('category')}
        options={[
          {
            key: 'any',
            label: t('categoryAny'),
            href: companiesHref({ ...query, category: undefined, page: 1 }),
            active: query.category === undefined,
          },
          ...CATEGORIES.map((category) => ({
            key: category,
            label: enums(`category.${category}`),
            href: companiesHref({ ...query, category, page: 1 }),
            active: query.category === category,
          })),
        ]}
      />
    </FacetPanel>
  );
}

/** The roster orders as a segmented row over the table. */
export function CompanySort({ query }: { query: CompanyQuery }) {
  const t = useTranslations('webCompanies');
  return (
    <SegmentedLinks
      label={t('roster.sortLabel')}
      options={COMPANY_SORTS.map((sort) => ({
        key: sort,
        label: t(`sort.${sort}`),
        href: companiesHref({ ...query, sort, page: 1 }),
        active: query.sort === sort,
      }))}
    />
  );
}

/** The filters in force over the roster, each removable by a link. */
export function CompanyFilterChips({ query }: { query: CompanyQuery }) {
  const t = useTranslations('webCompanies.roster');
  const enums = useTranslations('enums');
  const locale = useLocale();
  const without = (patch: Partial<CompanyQuery>): string =>
    companiesHref({ ...query, ...patch, page: 1 });
  const chips: FilterChip[] = [];
  if (query.q !== undefined) {
    chips.push({
      id: 'q',
      group: t('searchChip'),
      label: query.q,
      href: without({ q: undefined }),
    });
  }
  if (query.country !== undefined) {
    chips.push({
      id: 'country',
      group: t('country'),
      label: upstreamLabel(locale, 'country', query.country),
      href: without({ country: undefined }),
    });
  }
  if (query.category !== undefined) {
    chips.push({
      id: 'category',
      group: t('category'),
      label: enums(`category.${query.category}`),
      href: without({ category: undefined }),
    });
  }
  return (
    <FilterChips
      chips={chips}
      label={t('activeFilters')}
      removeLabel={t('removeFilter')}
      clearAll={
        chips.length > 1
          ? { label: t('reset'), href: companiesHref({ sort: query.sort, page: 1 }) }
          : undefined
      }
      renderLink={({ href, className, children, ...rest }) => (
        <Link href={href} className={className} aria-label={rest['aria-label']} scroll={false}>
          {children}
        </Link>
      )}
    />
  );
}
