import type { FilterChip } from '@pintell/ui';

import { FACET_KEYS, facetPatch, selectedValues, type FacetKey } from './facets';
import { tendersHref, updateTenderQuery, type TenderQuery } from './filters';

/** List filters the facet sidebar does not offer: one chip per value, as for a facet. */
export const LIST_KEYS = ['status', 'language', 'authority'] as const;
export type ListChipKey = (typeof LIST_KEYS)[number];

/** Filters shown as "name: value", the value read as typed or as a date or an amount. */
const VALUE_KEYS = [
  'deadlineFrom',
  'deadlineTo',
  'publishedFrom',
  'publishedTo',
  'modifiedFrom',
  'eligibility',
  'radar',
  'budgetMin',
  'budgetMax',
  'countryMatch',
  'sectorMatch',
  'projectId',
  'countryContains',
  'noticeStatus',
  'projectTeamLead',
  'projectStatus',
  'projectAgency',
  'projectAmountMin',
  'projectAmountMax',
] as const;
export type ValueChipKey = (typeof VALUE_KEYS)[number];

/** Yes/no filters: the chip is the sentence itself ("With a deadline"). */
export const FLAG_KEYS = ['hasDocuments', 'hasDeadline', 'hasProject'] as const;
export type FlagChipKey = (typeof FLAG_KEYS)[number];

export type ScalarChipKey = 'q' | ValueChipKey;
export type ChipKey = FacetKey | ListChipKey | ScalarChipKey;

/** The list filter without one of its values. */
function listWithout(query: TenderQuery, key: ListChipKey, value: string): Partial<TenderQuery> {
  switch (key) {
    case 'status':
      return { status: query.status.filter((item) => item !== value) };
    case 'language':
      return { language: query.language.filter((item) => item !== value) };
    case 'authority':
      return { authority: query.authority.filter((item) => item !== value) };
  }
}

export interface ChipLabeler {
  /** The filter's name, shown before the value ("Country: Uzbekistan"). */
  group: (key: ChipKey) => string;
  /** The value as the visitor reads it (translated names, formatted dates and amounts). */
  value: (key: ChipKey, value: string) => string;
  /** A yes/no filter as one phrase. */
  flag: (key: FlagChipKey, value: boolean) => string;
  /** "3 selected tenders". */
  selected: (count: number) => string;
}

/**
 * One removable chip per active filter value, each linking to the list
 * without that value (a plain link: works without JavaScript and can be
 * opened in a new tab). The feed/archive mode is not a filter: it has its own
 * switch and no chip.
 */
export function tenderFilterChips(query: TenderQuery, label: ChipLabeler): FilterChip[] {
  const without = (patch: Partial<TenderQuery>): string =>
    tendersHref(updateTenderQuery(query, patch));
  const chips: FilterChip[] = [];
  if (query.q !== undefined) {
    chips.push({
      id: 'q',
      group: label.group('q'),
      label: label.value('q', query.q),
      href: without({ q: undefined }),
    });
  }
  if (query.noticeId.length > 0) {
    chips.push({
      id: 'noticeId',
      label: label.selected(query.noticeId.length),
      href: without({ noticeId: [] }),
    });
  }
  for (const key of FACET_KEYS) {
    const selected = selectedValues(query, key);
    for (const value of selected) {
      const remaining = selected.filter((item) => item !== value);
      chips.push({
        id: `${key}:${value}`,
        group: label.group(key),
        label: label.value(key, value),
        href: without(facetPatch(query, key, remaining)),
      });
    }
  }
  for (const key of LIST_KEYS) {
    for (const value of query[key]) {
      chips.push({
        id: `${key}:${value}`,
        group: label.group(key),
        label: label.value(key, value),
        href: without(listWithout(query, key, value)),
      });
    }
  }
  for (const key of VALUE_KEYS) {
    const value = query[key];
    if (value !== undefined) {
      chips.push({
        id: key,
        group: label.group(key),
        label: label.value(key, String(value)),
        href: without({ [key]: undefined }),
      });
    }
  }
  for (const key of FLAG_KEYS) {
    const value = query[key];
    if (value !== undefined) {
      chips.push({ id: key, label: label.flag(key, value), href: without({ [key]: undefined }) });
    }
  }
  return chips;
}
