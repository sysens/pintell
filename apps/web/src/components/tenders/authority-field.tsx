'use client';

import { MultiSelectField, type MultiSelectFieldLabels, type MultiSelectOption } from '@pintell/ui';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';

import { useApiClient } from '@/lib/api/browser';
import { useDebounced } from '@/lib/experts/use-debounced';

export interface AuthorityFieldLabels {
  search: string;
  loading: string;
  failed: string;
}

/** How many authorities one search lists. */
const LIMIT = 30;

/**
 * Contracting authorities, searched on the server as the visitor types
 * (thousands of them, so they are not in the facets). The list loads when
 * the field first opens; the chosen ones stay listed first whatever the
 * search finds, and stay choosable when the search fails.
 */
export function AuthorityField({
  label,
  placeholder,
  icon,
  pickerLabels,
  labels,
  selected,
  onSelectedChange,
  formatCount,
}: {
  label: string;
  placeholder: string;
  icon: ReactNode;
  pickerLabels: MultiSelectFieldLabels;
  labels: AuthorityFieldLabels;
  selected: readonly string[];
  onSelectedChange: (values: string[]) => void;
  formatCount: (count: number) => string;
}) {
  const api = useApiClient();
  const [opened, setOpened] = useState(false);
  const [search, setSearch] = useState('');
  const typed = useDebounced(search.trim(), 300);
  const found = useQuery({
    queryKey: ['tender-authorities', typed],
    queryFn: ({ signal }) =>
      api.tenders.authorities({ ...(typed === '' ? {} : { q: typed }), limit: LIMIT }, { signal }),
    enabled: opened,
    placeholderData: keepPreviousData,
  });
  const items = found.data?.items ?? [];
  const counts = new Map(items.map((item) => [item.value, item.count]));
  const chosen = new Set(selected);
  const options: MultiSelectOption[] = [
    ...selected.map((value) => ({ value, label: value, count: counts.get(value) })),
    ...items
      .filter((item) => !chosen.has(item.value))
      .map((item) => ({ value: item.value, label: item.label ?? item.value, count: item.count })),
  ];
  let status: string | undefined;
  if (opened && found.isError) {
    status = labels.failed;
  } else if (opened && found.data === undefined) {
    status = labels.loading;
  }
  return (
    <MultiSelectField
      label={label}
      placeholder={placeholder}
      icon={icon}
      groups={[{ options }]}
      selected={selected}
      onSelectedChange={onSelectedChange}
      labels={{ ...pickerLabels, search: labels.search }}
      formatCount={formatCount}
      onSearchChange={setSearch}
      onOpenChange={(open) => {
        if (open) {
          setOpened(true);
        }
      }}
      status={status}
    />
  );
}
