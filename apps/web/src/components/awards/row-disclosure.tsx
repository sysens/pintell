'use client';

import { cn } from '@pintell/ui';
import { ChevronDownIcon } from 'lucide-react';
import { useId, useState, type ReactNode } from 'react';

/**
 * A ledger row whose last cell opens a full-width panel below the row (the
 * bidder lists of an award). A `<details>` would open inside its own grid
 * cell, so the toggle is a button that names the panel it controls.
 */
export function RowDisclosure({
  children,
  toggle,
  title,
  panel,
  className,
  toggleClassName,
}: {
  /** The row's other cells, placed by the row's own grid. */
  children: ReactNode;
  /** The toggle's visible content; the chevron is added after it. */
  toggle: ReactNode;
  title?: string;
  panel: ReactNode;
  className?: string;
  toggleClassName?: string;
}) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <>
      <div className={className}>
        {children}
        <button
          type="button"
          aria-expanded={open}
          aria-controls={id}
          title={title}
          onClick={() => {
            setOpen((value) => !value);
          }}
          className={cn(
            'text-heading focus-visible:ring-ring hover:bg-accent/60 inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-sm px-2 outline-none focus-visible:ring-2 sm:min-h-9',
            toggleClassName,
          )}
        >
          {toggle}
          <ChevronDownIcon
            aria-hidden="true"
            className={cn(
              'size-4 shrink-0 transition-transform duration-150',
              open && 'rotate-180',
            )}
          />
        </button>
      </div>
      <div id={id} hidden={!open} className="pb-5">
        {panel}
      </div>
    </>
  );
}
