'use client';

import type { ExpertFacetResponse } from '@pintell/contracts';
import { Button, FacetFilter, Skeleton, type FacetOption } from '@pintell/ui';
import { useTranslations } from 'next-intl';

import { useFormat } from '@/lib/format/use-format';
import { joinList } from '@/lib/url-state/list-params';

import {
  selectedValues,
  type DirectoryFilters,
  type DirectoryParams,
  type DirectoryPatch,
} from './directory-params';
import { useFacet, useTaxonomy } from './use-directory-queries';
import { useLocalized } from './use-localized';

/** Five families of a few roles each: one request counts them all. */
const TAXONOMY_FACET = { limit: 100 };

export interface LabelledValue {
  value: string;
  label: string;
}

/**
 * Options in taxonomy order with their counts under the other filters (no count until the
 * facet answers). Values only the facet reports (an inactive category experts still
 * carry) are appended, and a selected value nobody reports stays listed so it can be
 * cleared.
 */
export function withCounts(
  options: readonly LabelledValue[],
  response: ExpertFacetResponse | undefined,
  selected: readonly string[],
  unknownLabel: (value: string) => string,
): FacetOption[] {
  const items = response?.items ?? [];
  const counts = new Map(items.map((item) => [item.value, item.count] as const));
  const listed = new Set(options.map((option) => option.value));
  const extra = items
    .filter((item) => !listed.has(item.value) && item.count > 0)
    .map((item) => ({ value: item.value, label: item.name }));
  const known = new Set([...listed, ...extra.map((option) => option.value)]);
  const missing = selected
    .filter((value) => !known.has(value))
    .map((value) => ({ value, label: unknownLabel(value) }));
  return [...options, ...extra, ...missing].map((option) => ({
    ...option,
    count: response === undefined ? undefined : (counts.get(option.value) ?? 0),
  }));
}

/** Family, role and category as checkbox lists with counts (the taxonomy half of the panel). */
export function TaxonomyFilters({
  params,
  filters,
  onChange,
}: {
  params: DirectoryParams;
  filters: DirectoryFilters;
  onChange: (patch: DirectoryPatch) => void;
}) {
  const t = useTranslations('consoleExperts.filters');
  const tPicker = useTranslations('consoleExperts.picker');
  const tAction = useTranslations('common.action');
  const format = useFormat();
  const localized = useLocalized();
  const taxonomy = useTaxonomy();
  const familyFacet = useFacet('family', filters, TAXONOMY_FACET);
  const roleFacet = useFacet('role', filters, TAXONOMY_FACET);
  const categoryFacet = useFacet('category', filters, TAXONOMY_FACET);

  const data = taxonomy.data;
  if (data === undefined) {
    return taxonomy.isError ? (
      <div className="flex flex-col items-start gap-2 py-2">
        <p className="text-destructive text-xs">{t('taxonomyFailed')}</p>
        <Button variant="outline" size="sm" onClick={() => void taxonomy.refetch()}>
          {tAction('retry')}
        </Button>
      </div>
    ) : (
      <Skeleton className="h-48" />
    );
  }

  const families = selectedValues(params, 'family');
  const roles = selectedValues(params, 'role');
  const categories = selectedValues(params, 'category');
  const unknown = (id: string) => tPicker('unknown', { id });
  // With families chosen, only their roles are offered (plus roles already chosen).
  const roleOptions = data.families
    .flatMap((family) =>
      family.roles.map((role) => ({
        family: family.slug,
        value: role.slug,
        label: localized(role.name),
      })),
    )
    .filter(
      (role) =>
        families.length === 0 || families.includes(role.family) || roles.includes(role.value),
    );
  const shared = {
    labels: { showMore: tAction('showMore'), showLess: tAction('showLess') },
    formatCount: format.number,
  };

  return (
    <div className="flex flex-col">
      <FacetFilter
        {...shared}
        title={t('family')}
        options={withCounts(
          data.families.map((family) => ({ value: family.slug, label: localized(family.name) })),
          familyFacet.data,
          families,
          unknown,
        )}
        selected={families}
        onSelectedChange={(values) => {
          onChange({ family: joinList(values) });
        }}
      />
      <FacetFilter
        {...shared}
        title={t('role')}
        limit={8}
        options={withCounts(roleOptions, roleFacet.data, roles, unknown)}
        selected={roles}
        onSelectedChange={(values) => {
          onChange({ role: joinList(values) });
        }}
      />
      <FacetFilter
        {...shared}
        title={t('category')}
        limit={8}
        options={withCounts(
          data.categories.map((category) => ({ value: category.id, label: category.name })),
          categoryFacet.data,
          categories,
          unknown,
        )}
        selected={categories}
        onSelectedChange={(values) => {
          onChange({ category: joinList(values) });
        }}
      />
    </div>
  );
}
