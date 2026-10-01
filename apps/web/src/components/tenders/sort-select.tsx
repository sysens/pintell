'use client';

import { TENDER_SORTS, tenderSortSchema, type TenderSort } from '@pintell/contracts';
import { Label, Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@pintell/ui';
import { useId } from 'react';

import { effectiveSort } from '@/lib/tenders/list-modes';

import { useTenderListNavigation } from './list-navigation';

/**
 * Result order. Without an explicit choice the API orders a named view its
 * own way, and otherwise by relevance when there are search words and by
 * publication date without; the select shows that effective order.
 */
export function SortSelect({
  label,
  options,
}: {
  label: string;
  options: Readonly<Record<TenderSort, string>>;
}) {
  const { query, apply } = useTenderListNavigation();
  const id = useId();
  const effective = effectiveSort(query);
  const available = TENDER_SORTS.filter((sort) => sort !== 'relevance' || query.q !== undefined);
  return (
    <div className="flex min-w-0 flex-1 items-center gap-2 sm:flex-none">
      <Label
        htmlFor={id}
        className="text-muted-foreground shrink-0 text-xs font-semibold max-sm:sr-only"
      >
        {label}
      </Label>
      <Select
        value={effective}
        onValueChange={(value) => {
          const parsed = tenderSortSchema.safeParse(value);
          if (parsed.success) {
            apply({ sort: parsed.data });
          }
        }}
      >
        <SelectTrigger id={id} size="sm" className="bg-background w-full max-sm:h-11 sm:w-56">
          <SelectValue />
        </SelectTrigger>
        <SelectContent align="end">
          {available.map((sort) => (
            <SelectItem key={sort} value={sort}>
              {options[sort]}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
