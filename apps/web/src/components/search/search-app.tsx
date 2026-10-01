'use client';

import {
  CHUNK_SOURCE_TYPES,
  type ChunkSourceType,
  CONSULTING_SUBCATEGORIES,
  type ConsultingSubcategory,
  TENDER_CATEGORIES,
  type TenderCategory,
} from '@pintell/contracts';
import { Button, EmptyState, ErrorState, Input, Skeleton } from '@pintell/ui';
import { useQuery } from '@tanstack/react-query';
import { SearchIcon, TextSearchIcon } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useId, useState, type SyntheticEvent } from 'react';

import { DegradedNote } from '@/components/citations/degraded-note';
import { DockSplit } from '@/components/citations/dock-split';
import { useRouter } from '@/i18n/navigation';
import { useApiClient, useApiErrorMessage } from '@/lib/api/browser';
import { formatNumber } from '@/lib/format/numbers';
import type { SearchState } from '@/lib/search/params';

import { filteredSearchHref, type SearchFilters } from './search-filters';
import { SearchResultItem } from './search-result-item';
import { SearchSelect } from './search-select';

const CATEGORIES = TENDER_CATEGORIES.filter(
  (category): category is Exclude<TenderCategory, 'unknown'> => category !== 'unknown',
);

/**
 * Search over notices, documents and awards (legacy L-60), narrowed by
 * sector, consulting field and what a passage comes from. The URL holds the
 * submitted search; the form holds a draft, committed only on submit, so
 * typing never fires a search or rewrites history.
 */
export function SearchApp({ state, filters }: { state: SearchState; filters: SearchFilters }) {
  const t = useTranslations('webSearch');
  const enums = useTranslations('enums');
  const locale = useLocale();
  const describe = useApiErrorMessage();
  const api = useApiClient();
  const router = useRouter();
  const ids = useId();
  const [draft, setDraft] = useState(state.query ?? '');
  const [category, setCategory] = useState<TenderCategory | null>(state.category);
  const [subcategory, setSubcategory] = useState<ConsultingSubcategory | null>(filters.subcategory);
  const [sourceType, setSourceType] = useState<ChunkSourceType | null>(filters.sourceType);
  const [tooShort, setTooShort] = useState(false);
  const { query } = state;
  const results = useQuery({
    queryKey: ['search', query, state.category, filters.subcategory, filters.sourceType],
    queryFn: ({ signal }) =>
      api.search.query(
        {
          query: query ?? '',
          limit: 20,
          ...(state.category === null ? {} : { category: state.category }),
          ...(filters.subcategory === null ? {} : { subcategory: filters.subcategory }),
          ...(filters.sourceType === null ? {} : { sourceType: filters.sourceType }),
        },
        { signal },
      ),
    enabled: query !== null,
    staleTime: 5 * 60_000,
  });

  function submit(event: SyntheticEvent<HTMLFormElement>): void {
    event.preventDefault();
    const trimmed = draft.trim();
    if (trimmed.length < 2) {
      setTooShort(true);
      return;
    }
    setTooShort(false);
    router.push(
      filteredSearchHref({ query: trimmed.slice(0, 500), category }, { subcategory, sourceType }),
    );
  }

  return (
    <DockSplit>
      <div className="max-w-page mx-auto flex w-full flex-col gap-6 px-4 py-6 sm:px-6 sm:py-8">
        <form
          role="search"
          onSubmit={submit}
          className="bg-card @container flex flex-col gap-4 rounded-xl border p-4 sm:p-5"
          noValidate
        >
          <label htmlFor={`${ids}-q`} className="text-heading text-sm font-semibold">
            {t('form.label')}
          </label>
          <div className="flex flex-col gap-2 @2xl:flex-row">
            <div className="relative min-w-0 flex-1">
              <SearchIcon
                aria-hidden="true"
                className="text-muted-foreground pointer-events-none absolute top-1/2 left-3.5 size-4.5 -translate-y-1/2"
              />
              <Input
                id={`${ids}-q`}
                type="search"
                value={draft}
                maxLength={500}
                placeholder={t('form.placeholder')}
                aria-invalid={tooShort}
                aria-describedby={tooShort ? `${ids}-error` : undefined}
                onChange={(event) => {
                  setDraft(event.target.value);
                }}
                className="h-12 pl-10 text-[0.9375rem]"
              />
            </div>
            <Button type="submit" size="lg" className="h-12 px-6">
              {t('form.submit')}
            </Button>
          </div>
          {tooShort ? (
            <p id={`${ids}-error`} className="text-destructive-foreground text-xs">
              {t('form.tooShort')}
            </p>
          ) : null}
          <div className="grid gap-3 border-t pt-4 @xl:grid-cols-3">
            <SearchSelect
              id={`${ids}-category`}
              label={t('form.category')}
              anyLabel={t('form.anyCategory')}
              value={category}
              options={CATEGORIES.map((value) => ({ value, label: enums(`category.${value}`) }))}
              onChange={(value) => {
                setCategory(value);
                if (value !== 'consulting') {
                  setSubcategory(null);
                }
              }}
            />
            {category === 'consulting' ? (
              <SearchSelect
                id={`${ids}-subcategory`}
                label={t('form.subcategory')}
                anyLabel={t('form.anySubcategory')}
                value={subcategory}
                options={CONSULTING_SUBCATEGORIES.map((value) => ({
                  value,
                  label: enums(`subcategory.${value}`),
                }))}
                onChange={setSubcategory}
              />
            ) : null}
            <SearchSelect
              id={`${ids}-source`}
              label={t('form.sourceType')}
              anyLabel={t('form.anySourceType')}
              value={sourceType}
              options={CHUNK_SOURCE_TYPES.map((value) => ({
                value,
                label: enums(`chunkSourceType.${value}`),
              }))}
              onChange={setSourceType}
            />
          </div>
        </form>
        <section
          aria-label={t('results.label')}
          aria-busy={results.isFetching}
          className="flex flex-col gap-3"
        >
          {query === null ? (
            <EmptyState
              icon={<TextSearchIcon />}
              title={t('results.idleTitle')}
              description={t('results.idleBody')}
            />
          ) : results.data !== undefined ? (
            <>
              <p role="status" className="text-heading text-base font-semibold tracking-tight">
                {t('results.count', {
                  count: results.data.results.length,
                  ms: formatNumber(results.data.tookMs, locale),
                })}
              </p>
              <DegradedNote
                retrieval={results.data.retrieval}
                reason={results.data.degradedReason}
              />
              {results.data.results.length === 0 ? (
                <EmptyState title={t('results.noneTitle')} description={t('results.noneBody')} />
              ) : (
                <ol className="flex flex-col gap-3">
                  {results.data.results.map((result, index) => (
                    <SearchResultItem
                      key={`${result.chunkId ?? result.noticeId ?? ''}-${String(index)}`}
                      result={result}
                    />
                  ))}
                </ol>
              )}
            </>
          ) : results.error !== null ? (
            <ErrorState title={t('results.failed')} description={describe(results.error)} />
          ) : (
            <div className="flex flex-col gap-3" aria-busy="true">
              <Skeleton className="h-32 w-full rounded-lg" />
              <Skeleton className="h-32 w-full rounded-lg" />
            </div>
          )}
        </section>
      </div>
    </DockSplit>
  );
}
