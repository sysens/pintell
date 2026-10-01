'use client';

import { CEFR_LEVELS, DEGREES, LANGUAGE_PROFICIENCIES } from '@pintell/contracts';
import { cn, Input, Label } from '@pintell/ui';
import { useTranslations } from 'next-intl';
import { useId } from 'react';

import { NativeSelect } from '@/components/market/native-select';
import { useRouter } from '@/i18n/navigation';
import {
  EXPERIENCE_STEPS,
  expertsHref,
  LIST_FACETS,
  updateExpertQuery,
  type ExpertQuery,
} from '@/lib/experts/filters';
import { useTypedQuery } from '@/lib/navigation/use-typed-query';

import { FacetPicker } from './facet-picker';

const groupTitle = 'text-muted-foreground text-xs font-semibold tracking-[0.04em] uppercase';

/** Every directory filter; each change rewrites the URL, which is the only state. */
export function ExpertFilters({ query }: { query: ExpertQuery }) {
  const t = useTranslations('webExperts.filters');
  const enums = useTranslations('enums');
  const router = useRouter();
  const ids = useId();

  const apply = (patch: Partial<ExpertQuery>): void => {
    router.push(expertsHref(updateExpertQuery(query, patch)), { scroll: false });
  };

  // The search box follows the words 350 ms after the last keystroke,
  // replacing the history entry; Enter searches at once.
  const search = useTypedQuery(query.q, (q, { replace }) => {
    const href = expertsHref(updateExpertQuery(query, { q }));
    if (replace) {
      router.replace(href, { scroll: false });
    } else {
      router.push(href, { scroll: false });
    }
  });

  return (
    <div className="flex flex-col divide-y">
      <div className="flex flex-col gap-2 px-3 py-3">
        <Label htmlFor={`${ids}-q`} className={groupTitle}>
          {t('search')}
        </Label>
        <Input
          key={search.generation}
          id={`${ids}-q`}
          type="search"
          defaultValue={query.q}
          maxLength={200}
          onChange={(event) => {
            search.type(event.target.value);
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              search.submit(event.currentTarget.value);
            }
          }}
          placeholder={t('searchPlaceholder')}
        />
      </div>
      <fieldset className="flex flex-col gap-2 px-3 py-3">
        <legend className={cn(groupTitle, 'pb-2')}>{t('experience')}</legend>
        <div className="bg-muted/60 flex flex-wrap gap-0.5 rounded-md border p-0.5">
          {[undefined, ...EXPERIENCE_STEPS].map((years) => {
            const active = query.minExperienceYears === years;
            return (
              <button
                key={years ?? 'any'}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  apply({ minExperienceYears: years });
                }}
                className={cn(
                  'focus-visible:ring-ring inline-flex h-9 flex-1 items-center justify-center rounded-sm px-2 text-xs font-medium whitespace-nowrap transition-colors duration-150 outline-none focus-visible:ring-2 lg:h-7',
                  active
                    ? 'bg-background text-foreground ring-border ring-1'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {years === undefined ? t('anyExperience') : t('minYears', { years })}
              </button>
            );
          })}
        </div>
      </fieldset>
      <div className="flex flex-col gap-2 px-3 py-3">
        <Label htmlFor={`${ids}-degree`} className={groupTitle}>
          {t('degree')}
        </Label>
        <NativeSelect
          wrapperClassName="w-full"
          id={`${ids}-degree`}
          value={query.degree ?? ''}
          onChange={(event) => {
            apply({ degree: DEGREES.find((degree) => degree === event.target.value) });
          }}
        >
          <option value="">{t('anyDegree')}</option>
          {DEGREES.map((degree) => (
            <option key={degree} value={degree}>
              {t('minDegree', { degree: enums(`degree.${degree}`) })}
            </option>
          ))}
        </NativeSelect>
      </div>
      <FacetPicker
        facet="language"
        title={t('facet.language')}
        query={query}
        selected={query.lists.language}
        onChange={(values) => {
          apply({ lists: { ...query.lists, language: values } });
        }}
      />
      {query.lists.language.length === 0 ? null : (
        <div className="grid grid-cols-2 gap-2 px-3 py-3">
          <div className="flex flex-col gap-1">
            <Label htmlFor={`${ids}-level`} className="text-xs">
              {t('level')}
            </Label>
            <NativeSelect
              wrapperClassName="w-full"
              id={`${ids}-level`}
              value={query.languageLevel ?? ''}
              onChange={(event) => {
                apply({ languageLevel: CEFR_LEVELS.find((level) => level === event.target.value) });
              }}
            >
              <option value="">{t('anyLevel')}</option>
              {CEFR_LEVELS.map((level) => (
                <option key={level} value={level}>
                  {enums(`cefrLevel.${level}`)}
                </option>
              ))}
            </NativeSelect>
          </div>
          <div className="flex flex-col gap-1">
            <Label htmlFor={`${ids}-proficiency`} className="text-xs">
              {t('proficiency')}
            </Label>
            <NativeSelect
              wrapperClassName="w-full"
              id={`${ids}-proficiency`}
              value={query.proficiency ?? ''}
              onChange={(event) => {
                apply({
                  proficiency: LANGUAGE_PROFICIENCIES.find((value) => value === event.target.value),
                });
              }}
            >
              <option value="">{t('anyProficiency')}</option>
              {LANGUAGE_PROFICIENCIES.map((value) => (
                <option key={value} value={value}>
                  {enums(`languageProficiency.${value}`)}
                </option>
              ))}
            </NativeSelect>
          </div>
        </div>
      )}
      {LIST_FACETS.filter((facet) => facet !== 'language').map((facet, index) => (
        <FacetPicker
          key={facet}
          facet={facet}
          title={t(`facet.${facet}`)}
          query={query}
          selected={query.lists[facet]}
          defaultOpen={index === 0}
          onChange={(values) => {
            apply({ lists: { ...query.lists, [facet]: values } });
          }}
        />
      ))}
    </div>
  );
}
