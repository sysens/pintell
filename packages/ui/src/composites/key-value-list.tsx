import type { ComponentProps, ReactNode } from 'react';

import { cn } from '../lib/cn.js';

export interface KeyValueItem {
  /** Stable key; defaults to the item's position. */
  id?: string;
  label: ReactNode;
  value: ReactNode;
}

export interface KeyValueListProps extends Omit<ComponentProps<'dl'>, 'children'> {
  items: readonly KeyValueItem[];
  /**
   * `rows`: label and value side by side, as in the DevelopmentAid "Details"
   * card. `stacked`: label above value, for narrow sidebars.
   */
  layout?: 'rows' | 'stacked';
}

function isEmpty(value: ReactNode): boolean {
  return value === null || value === undefined || value === false || value === '';
}

/** Definition list of facts. Items without a value are left out rather than shown blank. */
export function KeyValueList({ items, layout = 'rows', className, ...props }: KeyValueListProps) {
  const visible = items.filter((item) => !isEmpty(item.value));
  if (visible.length === 0) {
    return null;
  }
  return (
    <dl data-slot="key-value-list" className={cn('flex flex-col', className)} {...props}>
      {visible.map((item, index) => (
        <div
          key={item.id ?? String(index)}
          className={cn(
            'border-b border-dashed py-2.5 first:pt-0 last:border-b-0 last:pb-0',
            layout === 'rows'
              ? 'grid gap-x-4 gap-y-0.5 sm:grid-cols-[minmax(7rem,35%)_minmax(0,1fr)] sm:items-baseline'
              : 'flex flex-col gap-1',
          )}
        >
          <dt className="text-muted-foreground text-xs font-medium">{item.label}</dt>
          <dd className="text-heading text-sm font-medium break-words">{item.value}</dd>
        </div>
      ))}
    </dl>
  );
}
