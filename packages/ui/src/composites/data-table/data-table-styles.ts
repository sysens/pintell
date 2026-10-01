/**
 * Class maps of the data table, after ReUI data-grid's layout: a muted header band with
 * small uppercase labels, hairline row borders, and two row heights. `compact` is the
 * console default (many columns, many rows); `comfortable` suits short tables of long text.
 */
export type DataTableDensity = 'compact' | 'comfortable';

export type DataTableAlign = 'start' | 'center' | 'end';

export const HEAD_CLASSES =
  'bg-subtle text-muted-foreground border-b text-left align-middle text-xs font-semibold tracking-[0.04em] whitespace-nowrap uppercase';

export const HEAD_DENSITY: Readonly<Record<DataTableDensity, string>> = {
  compact: 'h-9 px-3 first:ps-4 last:pe-4',
  comfortable: 'h-10 px-4 first:ps-5 last:pe-5',
};

export const CELL_DENSITY: Readonly<Record<DataTableDensity, string>> = {
  compact: 'px-3 py-2 first:ps-4 last:pe-4',
  comfortable: 'px-4 py-3 first:ps-5 last:pe-5',
};

export const ALIGN_CLASSES: Readonly<Record<DataTableAlign, string>> = {
  start: 'text-left',
  center: 'text-center',
  end: 'text-right',
};

/** Checkbox and row-menu columns: as narrow as their control. */
export const CONTROL_COLUMN = 'w-px whitespace-nowrap';
