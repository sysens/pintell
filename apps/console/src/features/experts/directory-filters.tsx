'use client';

import { CEFR_LEVELS, DEGREES, LANGUAGE_PROFICIENCIES } from '@pintell/contracts';
import { useTranslations } from 'next-intl';
import { useMemo, type ReactNode } from 'react';

import { SelectFilter } from '@/components/data/list-filters';

import {
  EXPERIENCE_THRESHOLDS,
  listPatch,
  selectedValues,
  toFilters,
  type DirectoryFilters,
  type DirectoryParams,
  type DirectoryPatch,
  type VocabularyFacet,
} from './directory-params';
import { TaxonomyFilters } from './taxonomy-filters';
import { VocabularyFilter } from './vocabulary-filter';

function FilterGroup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3 border-t pt-3 first:border-t-0 first:pt-0">
      <h2 className="text-heading text-sm font-bold">{title}</h2>
      {children}
    </section>
  );
}

function Vocabulary({
  facet,
  params,
  filters,
  onChange,
}: {
  facet: Exclude<VocabularyFacet, 'language'>;
  params: DirectoryParams;
  filters: DirectoryFilters;
  onChange: (patch: DirectoryPatch) => void;
}) {
  const t = useTranslations('consoleExperts.filters');
  return (
    <VocabularyFilter
      facet={facet}
      label={t(facet)}
      filters={filters}
      selected={selectedValues(params, facet)}
      multiple
      onChange={(values) => {
        onChange(listPatch(facet, values));
      }}
    />
  );
}

/**
 * The directory's filter panel: taxonomy lists with counts, vocabulary pickers and the
 * minimum thresholds (degree, CEFR level, years), grouped the way a tender states them.
 */
export function DirectoryFilterPanel({
  id,
  params,
  onChange,
}: {
  id: string;
  params: DirectoryParams;
  onChange: (patch: DirectoryPatch) => void;
}) {
  const t = useTranslations('consoleExperts.filters');
  const tEnums = useTranslations('enums');
  const filters = useMemo(() => toFilters(params), [params]);
  const shared = { params, filters, onChange };
  const years = params.minExperienceYears;
  // A hand-edited threshold outside the offered ones is still shown as chosen.
  const thresholds: readonly number[] =
    years === undefined || EXPERIENCE_THRESHOLDS.some((value) => value === years)
      ? EXPERIENCE_THRESHOLDS
      : [...EXPERIENCE_THRESHOLDS, years].sort((a, b) => a - b);

  return (
    <aside
      id={id}
      aria-label={t('label')}
      className="bg-card flex flex-col gap-3 self-start rounded-md border p-3"
    >
      <FilterGroup title={t('taxonomy')}>
        <TaxonomyFilters {...shared} />
      </FilterGroup>
      <FilterGroup title={t('work')}>
        <Vocabulary facet="job" {...shared} />
        <Vocabulary facet="skill" {...shared} />
        <Vocabulary facet="company" {...shared} />
        <Vocabulary facet="region" {...shared} />
        <SelectFilter
          label={t('minExperience')}
          value={years === undefined ? undefined : String(years)}
          options={thresholds.map((value) => ({
            value: String(value),
            label: t('yearsOrMore', { count: value }),
          }))}
          onChange={(value) => {
            onChange({ minExperienceYears: value === undefined ? undefined : Number(value) });
          }}
        />
      </FilterGroup>
      <FilterGroup title={t('education')}>
        <SelectFilter
          label={t('degree')}
          value={params.degree}
          options={DEGREES.map((degree, index) => ({
            value: degree,
            label:
              index === DEGREES.length - 1
                ? tEnums(`degree.${degree}`)
                : t('orHigher', { value: tEnums(`degree.${degree}`) }),
          }))}
          onChange={(degree) => {
            onChange({ degree });
          }}
        />
        <Vocabulary facet="institution" {...shared} />
      </FilterGroup>
      <FilterGroup title={t('languages')}>
        <VocabularyFilter
          facet="language"
          label={t('language')}
          filters={filters}
          selected={params.language === undefined ? [] : [params.language]}
          multiple={false}
          onChange={(values) => {
            onChange({ language: values[0] });
          }}
        />
        <SelectFilter
          label={t('languageLevel')}
          value={params.languageLevel}
          options={CEFR_LEVELS.map((level, index) => ({
            value: level,
            label: index === CEFR_LEVELS.length - 1 ? level : t('orHigher', { value: level }),
          }))}
          onChange={(languageLevel) => {
            onChange({ languageLevel });
          }}
        />
        <SelectFilter
          label={t('proficiency')}
          value={params.proficiency}
          options={LANGUAGE_PROFICIENCIES.map((value) => ({
            value,
            label: tEnums(`languageProficiency.${value}`),
          }))}
          onChange={(proficiency) => {
            onChange({ proficiency });
          }}
        />
      </FilterGroup>
      <FilterGroup title={t('credentials')}>
        <Vocabulary facet="organization" {...shared} />
        <Vocabulary facet="certificate" {...shared} />
        <Vocabulary facet="issuer" {...shared} />
      </FilterGroup>
    </aside>
  );
}
