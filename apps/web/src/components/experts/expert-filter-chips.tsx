'use client';

import type { ExpertFacet } from '@pintell/contracts';
import { FilterChips, type FilterChip } from '@pintell/ui';
import { useQueries } from '@tanstack/react-query';
import { useLocale, useTranslations } from 'next-intl';

import { Link } from '@/i18n/navigation';
import { useApiClient } from '@/lib/api/browser';
import {
  EMPTY_EXPERT_QUERY,
  expertsHref,
  LIST_FACETS,
  updateExpertQuery,
  type ExpertQuery,
} from '@/lib/experts/filters';

/**
 * Names of the selected values in the reader's locale, read by id (legacy facet `id=`):
 * a value nobody matches under the other filters keeps its name. Only the facet's own
 * selection is sent, so changing another filter does not refetch the names.
 */
function useSelectedNames(query: ExpertQuery): Map<string, string> {
  const api = useApiClient();
  const locale = useLocale();
  const facets: ExpertFacet[] = LIST_FACETS.filter((facet) => query.lists[facet].length > 0);
  const results = useQueries({
    queries: facets.map((facet) => ({
      queryKey: ['expert-facet-names', facet, query.lists[facet], locale],
      queryFn: ({ signal }: { signal: AbortSignal }) =>
        api.experts.facet(facet, { id: [...query.lists[facet]] }, { signal }),
      staleTime: 5 * 60_000,
    })),
  });
  const names = new Map<string, string>();
  for (const result of results) {
    for (const item of result.data?.items ?? []) {
      names.set(`${result.data?.facet ?? ''}:${item.value}`, item.name);
    }
  }
  return names;
}

/** The active directory filters above the results, each removable, with "clear all". */
export function ExpertFilterChips({ query }: { query: ExpertQuery }) {
  const t = useTranslations('webExperts.filters');
  const enums = useTranslations('enums');
  const common = useTranslations('common.action');
  const names = useSelectedNames(query);
  const name = (facet: ExpertFacet, value: string): string =>
    names.get(`${facet}:${value}`) ?? t('selectedValue');

  const chips: FilterChip[] = [];
  if (query.q !== undefined) {
    chips.push({
      id: 'q',
      group: t('search'),
      label: query.q,
      href: expertsHref(updateExpertQuery(query, { q: undefined })),
    });
  }
  for (const facet of LIST_FACETS) {
    for (const value of query.lists[facet]) {
      chips.push({
        id: `${facet}:${value}`,
        group: t(`facet.${facet}`),
        label: name(facet, value),
        href: expertsHref(
          updateExpertQuery(query, {
            lists: { ...query.lists, [facet]: query.lists[facet].filter((item) => item !== value) },
          }),
        ),
      });
    }
  }
  if (query.languageLevel !== undefined) {
    chips.push({
      id: 'languageLevel',
      group: t('level'),
      label: enums(`cefrLevel.${query.languageLevel}`),
      href: expertsHref(updateExpertQuery(query, { languageLevel: undefined })),
    });
  }
  if (query.proficiency !== undefined) {
    chips.push({
      id: 'proficiency',
      group: t('proficiency'),
      label: enums(`languageProficiency.${query.proficiency}`),
      href: expertsHref(updateExpertQuery(query, { proficiency: undefined })),
    });
  }
  if (query.degree !== undefined) {
    chips.push({
      id: 'degree',
      group: t('degree'),
      label: t('minDegree', { degree: enums(`degree.${query.degree}`) }),
      href: expertsHref(updateExpertQuery(query, { degree: undefined })),
    });
  }
  if (query.minExperienceYears !== undefined) {
    chips.push({
      id: 'experience',
      group: t('experience'),
      label: t('minYears', { years: query.minExperienceYears }),
      href: expertsHref(updateExpertQuery(query, { minExperienceYears: undefined })),
    });
  }
  return (
    <FilterChips
      chips={chips}
      label={t('active')}
      removeLabel={t('remove')}
      clearAll={{ label: common('clearFilters'), href: expertsHref(EMPTY_EXPERT_QUERY) }}
      renderLink={({ href, className, children, ...rest }) => (
        <Link href={href} className={className} aria-label={rest['aria-label']} scroll={false}>
          {children}
        </Link>
      )}
    />
  );
}
