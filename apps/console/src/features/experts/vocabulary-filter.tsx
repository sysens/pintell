'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';

import { useFormat } from '@/lib/format/use-format';

import type { DirectoryFilters, VocabularyFacet } from './directory-params';
import { FacetPicker, type PickerStatus } from './facet-picker';
import { knownName, rememberNames } from './term-names';
import { useFacet, useTermNames } from './use-directory-queries';

/** Keystrokes settle for this long before the facet is asked for matching values. */
const SEARCH_DEBOUNCE_MS = 250;

function useSettled(value: string, delay: number): string {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => {
      setSettled(value);
    }, delay);
    return () => {
      clearTimeout(timer);
    };
  }, [value, delay]);
  return settled;
}

export interface VocabularyFilterProps {
  facet: VocabularyFacet;
  label: string;
  filters: DirectoryFilters;
  /** Term ids from the URL. */
  selected: readonly string[];
  /** `language` takes one value: a pick replaces it. */
  multiple: boolean;
  onChange: (values: string[]) => void;
}

/**
 * A vocabulary filter: values counted under the other filters, narrowed by typing
 * (`contains`). The facet is only asked while the list is open, or while a chosen id
 * still has no name to show.
 */
export function VocabularyFilter({
  facet,
  label,
  filters,
  selected,
  multiple,
  onChange,
}: VocabularyFilterProps) {
  const t = useTranslations('consoleExperts.picker');
  const format = useFormat();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const contains = useSettled(text.trim(), SEARCH_DEBOUNCE_MS);
  const unnamed = selected.filter((value) => knownName(facet, value) === undefined);
  const first = useFacet(facet, filters, { enabled: open || unnamed.length > 0 });
  // A chosen value the facet does not list keeps its name (a shared link, a zero count).
  useTermNames(facet, first.isFetching ? [] : unnamed);
  const matching = useFacet(facet, filters, {
    contains: contains === '' ? undefined : contains,
    enabled: open && contains !== '',
  });
  const shown = contains === '' ? first : matching;
  const chosen = new Set(selected);
  const options = (shown.data?.items ?? []).filter((item) => !chosen.has(item.value));
  const status: PickerStatus = shown.isError
    ? 'failed'
    : shown.isFetching || text.trim() !== contains
      ? 'loading'
      : 'ready';

  return (
    <FacetPicker
      label={label}
      selected={selected.map((value) => ({
        value,
        name: knownName(facet, value) ?? t('unknown', { id: value }),
      }))}
      options={options}
      status={status}
      formatCount={format.number}
      onSearch={setText}
      onOpenChange={setOpen}
      onPick={(option) => {
        rememberNames(facet, [option]);
        onChange(multiple ? [...selected, option.value] : [option.value]);
      }}
      onRemove={(value) => {
        onChange(selected.filter((item) => item !== value));
      }}
    />
  );
}
