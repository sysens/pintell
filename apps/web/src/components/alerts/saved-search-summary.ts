import type {
  ConsultingSubcategory,
  NoticeSource,
  TenderCategory,
  TenderFilters,
  TenderStage,
} from '@pintell/contracts';

/** Locale-aware names for the filter values a saved search can hold. */
export interface FilterSummaryLabels {
  query: (text: string) => string;
  source: (source: NoticeSource) => string;
  country: (country: string) => string;
  category: (category: TenderCategory) => string;
  subcategory: (subcategory: ConsultingSubcategory) => string;
  stage: (stage: TenderStage) => string;
}

export interface FilterSummaryItem {
  /** Stable across renders: the field and the value. */
  key: string;
  label: string;
}

/**
 * What a saved search covers, as short labels in a fixed order (words, then
 * source, country, sector, focus, stage), so two searches can be compared at a
 * glance. Filters without a label of their own (date ranges, project ids) are
 * left out here; the results page still applies them.
 */
export function summarizeFilters(
  filters: TenderFilters,
  labels: FilterSummaryLabels,
): FilterSummaryItem[] {
  const items: FilterSummaryItem[] = [];
  if (filters.q !== undefined && filters.q.trim() !== '') {
    items.push({ key: 'q', label: labels.query(filters.q.trim()) });
  }
  for (const source of filters.source ?? []) {
    items.push({ key: `source:${source}`, label: labels.source(source) });
  }
  for (const country of filters.country ?? []) {
    items.push({ key: `country:${country}`, label: labels.country(country) });
  }
  for (const category of filters.category ?? []) {
    items.push({ key: `category:${category}`, label: labels.category(category) });
  }
  for (const subcategory of filters.subcategory ?? []) {
    items.push({ key: `subcategory:${subcategory}`, label: labels.subcategory(subcategory) });
  }
  for (const stage of filters.stage ?? []) {
    items.push({ key: `stage:${stage}`, label: labels.stage(stage) });
  }
  return items;
}
