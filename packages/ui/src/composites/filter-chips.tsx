import { XIcon } from 'lucide-react';
import type { ReactNode } from 'react';

import { cn } from '../lib/cn.js';

export interface FilterChip {
  /** Identifies the filter to the remove handler. */
  id: string;
  label: string;
  /** Facet name shown before the value, e.g. "Source". */
  group?: string;
  /** URL of the same listing without this filter (link mode). */
  href?: string;
}

/** Props handed to `renderLink`; spread them onto the router's link component. */
export interface FilterChipLinkProps {
  href: string;
  className: string;
  'aria-label'?: string;
  children: ReactNode;
}

export interface FilterChipsProps {
  chips: readonly FilterChip[];
  /** Prefix of each remove control's accessible name, e.g. "Remove filter". */
  removeLabel: string;
  /** Button mode: called with the chip id. Used for chips without `href`. */
  onRemove?: (id: string) => void;
  /** Link mode: renders the app's router link (e.g. Next `Link`) for chips with `href`. */
  renderLink?: (props: FilterChipLinkProps) => ReactNode;
  /** A trailing "clear all" control, as a link (`href`) or a button (`onClick`). */
  clearAll?: { label: string; href?: string; onClick?: () => void };
  /** Accessible name of the chip list, e.g. "Active filters". */
  label: string;
  className?: string;
}

// ReUI filters chip: field and value segments, the remove control closing the chip.
// The remove target grows to 44px on touch screens through its ::after.
const removeClasses =
  'relative inline-flex w-7 shrink-0 items-center justify-center self-stretch rounded-r-[calc(var(--radius-md)-1px)] border-l text-muted-foreground transition-colors duration-150 outline-none hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset max-sm:after:absolute max-sm:after:-inset-y-1.5 max-sm:after:-inset-x-1 max-sm:after:content-[""]';
const clearClasses =
  'inline-flex h-7 items-center rounded-md px-2 text-xs font-semibold text-link outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring max-sm:h-11';

function defaultLink(props: FilterChipLinkProps): ReactNode {
  return (
    <a href={props.href} className={props.className} aria-label={props['aria-label']}>
      {props.children}
    </a>
  );
}

/** The active filters above a result list, each removable, with an optional "clear all". */
export function FilterChips({
  chips,
  removeLabel,
  onRemove,
  renderLink = defaultLink,
  clearAll,
  label,
  className,
}: FilterChipsProps) {
  if (chips.length === 0) {
    return null;
  }

  function removeControl(chip: FilterChip) {
    const name = `${removeLabel}: ${chip.group ? `${chip.group} ` : ''}${chip.label}`;
    const icon = <XIcon className="size-3.5" aria-hidden="true" />;
    if (chip.href) {
      return renderLink({
        href: chip.href,
        className: removeClasses,
        'aria-label': name,
        children: icon,
      });
    }
    if (onRemove) {
      return (
        <button
          type="button"
          aria-label={name}
          className={removeClasses}
          onClick={() => {
            onRemove(chip.id);
          }}
        >
          {icon}
        </button>
      );
    }
    return null;
  }

  return (
    <div data-slot="filter-chips" className={cn('flex flex-wrap items-center gap-2', className)}>
      <ul aria-label={label} className="flex max-w-full flex-wrap items-center gap-2">
        {chips.map((chip) => (
          <li
            key={chip.id}
            className="bg-background text-foreground inline-flex h-8 max-w-full items-stretch rounded-md border text-xs shadow-xs"
          >
            {chip.group ? (
              <span className="bg-muted/60 text-muted-foreground flex shrink-0 items-center rounded-l-[calc(var(--radius-md)-1px)] border-r px-2">
                {chip.group}
                <span className="sr-only">:</span>
              </span>
            ) : null}
            <span className="flex min-w-0 items-center px-2 font-semibold">
              <span className="truncate">{chip.label}</span>
            </span>
            {removeControl(chip)}
          </li>
        ))}
      </ul>
      {clearAll?.href
        ? renderLink({ href: clearAll.href, className: clearClasses, children: clearAll.label })
        : null}
      {clearAll && !clearAll.href && clearAll.onClick ? (
        <button type="button" className={clearClasses} onClick={clearAll.onClick}>
          {clearAll.label}
        </button>
      ) : null}
    </div>
  );
}
