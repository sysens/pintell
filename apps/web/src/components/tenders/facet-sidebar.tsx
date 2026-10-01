'use client';

import { FacetFilter, type FacetOption } from '@pintell/ui';
import { useLocale } from 'next-intl';

import { formatNumber } from '@/lib/format/numbers';
import { facetPatch, type FacetKey } from '@/lib/tenders/facets';

import { useTenderListNavigation } from './list-navigation';

export interface FacetGroupView {
  key: FacetKey;
  title: string;
  options: FacetOption[];
  selected: string[];
}

export interface FacetSidebarProps {
  groups: readonly FacetGroupView[];
  labels: { showMore: string; showLess: string };
  /** Shown instead of counts when the facet request failed. */
  notice?: string;
}

/** Long vocabularies show more options before "show more". */
const LIMITS: Partial<Record<FacetKey, number>> = { country: 8, procurementMethod: 6 };

/**
 * The filter sidebar: one collapsible checkbox group per facet, with result
 * counts. A change navigates to the list's new URL (see list-navigation).
 */
export function FacetSidebar({ groups, labels, notice }: FacetSidebarProps) {
  const { query, apply } = useTenderListNavigation();
  const locale = useLocale();
  return (
    <div className="flex flex-col">
      {notice === undefined ? null : (
        <p className="text-muted-foreground border-b pb-3 text-xs">{notice}</p>
      )}
      {groups.map((group) => (
        <FacetFilter
          key={group.key}
          title={group.title}
          options={group.options}
          selected={group.selected}
          onSelectedChange={(values) => {
            apply(facetPatch(query, group.key, values));
          }}
          labels={labels}
          limit={LIMITS[group.key] ?? 5}
          formatCount={(count) => formatNumber(count, locale)}
        />
      ))}
    </div>
  );
}
