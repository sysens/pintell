import {
  BIDDER_ROLES,
  CONSULTING_SUBCATEGORIES,
  TENDER_CATEGORIES,
  type TenderFacets,
} from '@pintell/contracts';
import { FilterChips, type FilterChip } from '@pintell/ui';
import { useLocale, useTranslations } from 'next-intl';

import { FacetLinkGroup, FacetPanel } from '@/components/market/facet-links';
import { Link } from '@/i18n/navigation';
import { upstreamLabel } from '@/lib/i18n/upstream';
import { awardsHref, type AwardQuery } from '@/lib/market/query';

const CATEGORIES = TENDER_CATEGORIES.filter((category) => category !== 'unknown');

function withCategory(query: AwardQuery, category: AwardQuery['category']): AwardQuery {
  // A consulting focus only exists within consulting.
  return {
    ...query,
    category,
    subcategory: category === 'consulting' ? query.subcategory : undefined,
    page: 1,
  };
}

/** The awards feed's filters: country, sector, consulting focus and the bidder role named. */
export function AwardFilters({
  query,
  facets,
}: {
  query: AwardQuery;
  facets: TenderFacets | null;
}) {
  const t = useTranslations('webAwards');
  const enums = useTranslations('enums');
  const locale = useLocale();
  const countries = (facets?.countries ?? []).filter((bucket) => bucket.count > 0);
  const filtered =
    query.country !== undefined || query.category !== undefined || query.role !== undefined;
  return (
    <FacetPanel
      title={t('filters.title')}
      clear={
        filtered ? { label: t('filters.reset'), href: awardsHref({ q: query.q, page: 1 }) } : null
      }
    >
      <FacetLinkGroup
        title={t('filters.country')}
        options={[
          {
            key: 'any',
            label: t('filters.countryAny'),
            href: awardsHref({ ...query, country: undefined, page: 1 }),
            active: query.country === undefined,
          },
          ...countries.map((bucket) => ({
            key: bucket.value,
            label: upstreamLabel(locale, 'country', bucket.value),
            href: awardsHref({ ...query, country: bucket.value, page: 1 }),
            active: query.country === bucket.value,
          })),
        ]}
      />
      <FacetLinkGroup
        title={t('filters.category')}
        options={[
          {
            key: 'any',
            label: t('filters.categoryAny'),
            href: awardsHref(withCategory(query, undefined)),
            active: query.category === undefined,
          },
          ...CATEGORIES.map((category) => ({
            key: category,
            label: enums(`category.${category}`),
            href: awardsHref(withCategory(query, category)),
            active: query.category === category,
          })),
        ]}
      />
      {query.category === 'consulting' ? (
        <FacetLinkGroup
          title={t('filters.subcategory')}
          options={[
            {
              key: 'any',
              label: t('filters.subcategoryAny'),
              href: awardsHref({ ...query, subcategory: undefined, page: 1 }),
              active: query.subcategory === undefined,
            },
            ...CONSULTING_SUBCATEGORIES.map((subcategory) => ({
              key: subcategory,
              label: enums(`subcategory.${subcategory}`),
              href: awardsHref({ ...query, subcategory, page: 1 }),
              active: query.subcategory === subcategory,
            })),
          ]}
        />
      ) : null}
      <FacetLinkGroup
        title={t('filters.role')}
        options={[
          {
            key: 'any',
            label: t('filters.roleAll'),
            href: awardsHref({ ...query, role: undefined, page: 1 }),
            active: query.role === undefined,
          },
          ...BIDDER_ROLES.map((role) => ({
            key: role,
            label: t(`roleFilter.${role}`),
            href: awardsHref({ ...query, role, page: 1 }),
            active: query.role === role,
          })),
        ]}
      />
    </FacetPanel>
  );
}

/** The filters in force over the results, each removable by a link. */
export function AwardFilterChips({ query }: { query: AwardQuery }) {
  const t = useTranslations('webAwards');
  const enums = useTranslations('enums');
  const locale = useLocale();
  const chips: FilterChip[] = [];
  const without = (patch: Partial<AwardQuery>): string =>
    awardsHref({ ...query, ...patch, page: 1 });
  if (query.q !== undefined) {
    chips.push({
      id: 'q',
      group: t('chips.search'),
      label: query.q,
      href: without({ q: undefined }),
    });
  }
  if (query.country !== undefined) {
    chips.push({
      id: 'country',
      group: t('filters.country'),
      label: upstreamLabel(locale, 'country', query.country),
      href: without({ country: undefined }),
    });
  }
  if (query.category !== undefined) {
    chips.push({
      id: 'category',
      group: t('filters.category'),
      label: enums(`category.${query.category}`),
      href: without({ category: undefined, subcategory: undefined }),
    });
  }
  if (query.subcategory !== undefined) {
    chips.push({
      id: 'subcategory',
      group: t('filters.subcategory'),
      label: enums(`subcategory.${query.subcategory}`),
      href: without({ subcategory: undefined }),
    });
  }
  if (query.role !== undefined) {
    chips.push({
      id: 'role',
      group: t('filters.role'),
      label: t(`roleFilter.${query.role}`),
      href: without({ role: undefined }),
    });
  }
  return (
    <FilterChips
      chips={chips}
      label={t('chips.label')}
      removeLabel={t('chips.remove')}
      clearAll={
        chips.length > 1 ? { label: t('filters.reset'), href: awardsHref({ page: 1 }) } : undefined
      }
      renderLink={({ href, className, children, ...rest }) => (
        <Link href={href} className={className} aria-label={rest['aria-label']} scroll={false}>
          {children}
        </Link>
      )}
    />
  );
}
