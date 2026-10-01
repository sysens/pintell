import type { FacetOption } from '@pintell/ui';

import type { FacetLabeler } from './facet-labels';

/** A facet count as the API sends it; `label` is the upstream name, when it has one. */
export interface FacetBucket {
  value: string;
  count: number;
  label: string | null;
}

/** Options from the API buckets, plus any selected value the buckets no longer list. */
export function toOptions(
  buckets: readonly FacetBucket[],
  label: FacetLabeler,
  selected: readonly string[],
): FacetOption[] {
  const options: FacetOption[] = buckets.map((bucket) => ({
    value: bucket.value,
    label: label(bucket.value, bucket.label),
    count: bucket.count,
  }));
  for (const value of selected) {
    if (!options.some((option) => option.value === value)) {
      options.push({ value, label: label(value, null), count: 0 });
    }
  }
  return options;
}
