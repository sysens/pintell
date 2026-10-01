'use client';

import { SearchBar } from '@pintell/ui';

import { useTypedQuery } from '@/lib/navigation/use-typed-query';

import { useTenderListNavigation } from './list-navigation';

export interface TenderSearchProps {
  /** Locale-prefixed list address, for the plain GET form used before JavaScript loads. */
  action: string;
  labels: { label: string; placeholder: string; submit: string };
}

/**
 * The large search field above the list. With JavaScript it searches as the
 * visitor types (legacy `FilterPanel`), keeping every active filter; Enter
 * searches at once. Without JavaScript it is a plain GET form.
 */
export function TenderSearch({ action, labels }: TenderSearchProps) {
  const { query, apply } = useTenderListNavigation();
  const search = useTypedQuery(query.q, (q, options) => {
    apply({ q }, options);
  });
  return (
    <SearchBar
      key={search.generation}
      action={action}
      label={labels.label}
      placeholder={labels.placeholder}
      submitLabel={labels.submit}
      defaultValue={query.q}
      onChange={(event) => {
        const field = event.target;
        if (field instanceof HTMLInputElement && field.type === 'search') {
          search.type(field.value);
        }
      }}
      onSearch={(text) => {
        search.submit(text);
      }}
    />
  );
}
