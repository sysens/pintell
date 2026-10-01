'use client';

import type { ExpertFacet } from '@pintell/contracts';
import { Checkbox, cn, Input } from '@pintell/ui';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { ChevronDownIcon } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useId, useState } from 'react';

import { useApiClient } from '@/lib/api/browser';
import { pinChosen, toFacetParams, type ExpertQuery } from '@/lib/experts/filters';
import { useDebounced } from '@/lib/experts/use-debounced';
import { formatNumber } from '@/lib/format/numbers';

export interface FacetPickerProps {
  facet: ExpertFacet;
  title: string;
  query: ExpertQuery;
  selected: readonly string[];
  onChange: (values: string[]) => void;
  defaultOpen?: boolean;
}

/**
 * One filter group of the directory: values with counts under the other
 * active filters, loaded when the group is opened, narrowed by a type-ahead.
 */
export function FacetPicker({
  facet,
  title,
  query,
  selected,
  onChange,
  defaultOpen = false,
}: FacetPickerProps) {
  const t = useTranslations('webExperts.filters');
  const locale = useLocale();
  const api = useApiClient();
  const id = useId();
  const [open, setOpen] = useState(defaultOpen || selected.length > 0);
  const [contains, setContains] = useState('');
  const typed = useDebounced(contains.trim(), 350);
  const values = useQuery({
    queryKey: ['expert-facet', facet, query, typed],
    queryFn: ({ signal }) =>
      api.experts.facet(
        facet,
        { ...toFacetParams(query), ...(typed === '' ? {} : { contains: typed }), limit: 30 },
        { signal },
      ),
    enabled: open,
    placeholderData: keepPreviousData,
  });
  // The chosen values themselves, counted under the other filters even at zero.
  const chosenValues = useQuery({
    queryKey: ['expert-facet', facet, query, { id: selected }],
    queryFn: ({ signal }) =>
      api.experts.facet(facet, { ...toFacetParams(query), id: [...selected] }, { signal }),
    enabled: open && selected.length > 0,
    placeholderData: keepPreviousData,
  });
  const chosen = new Set(selected);
  // Previous data lingers while refetching; a value just unticked is not pinned again.
  const pinned = (chosenValues.data?.items ?? []).filter((item) => chosen.has(item.value));
  const items = values.data === undefined ? undefined : pinChosen(values.data.items, pinned);

  function toggle(value: string, checked: boolean): void {
    onChange(checked ? [...selected, value] : selected.filter((item) => item !== value));
  }

  return (
    <div className="px-3 py-3">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={`${id}-values`}
        onClick={() => {
          setOpen(!open);
        }}
        className="text-muted-foreground hover:text-foreground focus-visible:ring-ring flex min-h-9 w-full items-center justify-between gap-2 rounded-sm text-left text-xs font-semibold tracking-[0.04em] uppercase outline-none focus-visible:ring-2 lg:min-h-6"
      >
        <span className="flex items-center gap-2">
          {title}
          {selected.length > 0 ? (
            <span className="bg-primary text-primary-foreground rounded-sm px-1.5 text-[0.6875rem] leading-5 tracking-normal tabular-nums">
              {selected.length}
            </span>
          ) : null}
        </span>
        <ChevronDownIcon
          aria-hidden="true"
          className={cn('size-4 transition-transform duration-150', open && 'rotate-180')}
        />
      </button>
      {open ? (
        <div id={`${id}-values`} className="flex flex-col gap-2 pt-2">
          <Input
            type="search"
            value={contains}
            onChange={(event) => {
              setContains(event.target.value);
            }}
            placeholder={t('narrow')}
            aria-label={t('narrowLabel', { facet: title })}
            className="h-8 text-xs"
          />
          {values.error !== null ? (
            <p role="alert" className="text-destructive-foreground text-xs">
              {t('facetFailed')}
            </p>
          ) : items === undefined ? (
            <p className="text-muted-foreground text-xs">{t('loading')}</p>
          ) : items.length === 0 ? (
            <p className="text-muted-foreground text-xs">{t('noValues')}</p>
          ) : (
            <ul
              aria-label={title}
              className="flex max-h-64 flex-col gap-0.5 overflow-y-auto"
              aria-busy={values.isFetching || chosenValues.isFetching}
            >
              {items.map((item, index) => {
                const optionId = `${id}-${String(index)}`;
                return (
                  <li key={item.value} className="flex items-start gap-2.5 py-1.5 lg:py-1">
                    <Checkbox
                      id={optionId}
                      checked={chosen.has(item.value)}
                      onCheckedChange={(state) => {
                        toggle(item.value, state === true);
                      }}
                      className="mt-0.5"
                    />
                    <label
                      htmlFor={optionId}
                      className="text-foreground flex min-w-0 flex-1 cursor-pointer justify-between gap-2 text-sm leading-snug"
                    >
                      <span className="min-w-0 break-words">{item.name}</span>
                      <span className="text-muted-foreground shrink-0 text-xs tabular-nums">
                        {formatNumber(item.count, locale)}
                      </span>
                    </label>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      ) : null}
    </div>
  );
}
