'use client';

import { cn, Scrollspy } from '@pintell/ui';
import { useEffect, useRef } from 'react';

export interface SectionNavItem {
  id: string;
  label: string;
}

export interface SectionNavProps {
  label: string;
  items: readonly SectionNavItem[];
  /**
   * `rail`: a vertical list in its own column (xl and up). `strip`: a sticky
   * horizontal bar above the content, for narrower screens.
   */
  variant: 'rail' | 'strip';
  className?: string;
}

/** Room left above a section when the navigation scrolls to it, clear of the sticky strip. */
const SCROLL_OFFSET = 72;

const linkBase =
  'focus-visible:ring-ring text-muted-foreground hover:text-foreground rounded-md font-medium outline-none transition-colors duration-150 focus-visible:ring-2 data-[active=true]:text-heading';

/**
 * "On this page": the tender's sections as a ReUI Scrollspy. The anchors are
 * real links, so without JavaScript they still jump to the section; with it
 * the section in view is marked. The address is left alone: marking a section
 * on load must not rewrite the tender's URL.
 */
export function SectionNav({ label, items, variant, className }: SectionNavProps) {
  const documentRef = useRef<Document | null>(null);
  // Scrollspy reads the ref when the page scrolls, so setting it after mount is enough.
  useEffect(() => {
    documentRef.current = document;
  }, []);
  const rail = variant === 'rail';
  return (
    <nav aria-label={label} className={className}>
      {rail ? (
        <p className="text-muted-foreground px-2.5 pb-2 text-[0.6875rem] font-semibold tracking-[0.04em] uppercase">
          {label}
        </p>
      ) : null}
      <Scrollspy targetRef={documentRef} offset={SCROLL_OFFSET} history={false}>
        <ul
          className={cn(
            rail
              ? 'flex flex-col gap-0.5 border-l'
              : '-mx-4 flex [scrollbar-width:none] gap-1 overflow-x-auto px-4 sm:mx-0 sm:px-0',
          )}
        >
          {items.map((item) => (
            <li key={item.id} className="shrink-0">
              <a
                href={`#${item.id}`}
                data-scrollspy-anchor={item.id}
                className={cn(
                  linkBase,
                  rail
                    ? 'data-[active=true]:border-primary -ml-px block rounded-l-none border-l-2 border-transparent py-1.5 pr-2 pl-3 text-[0.8125rem]'
                    : 'hover:bg-accent data-[active=true]:bg-accent inline-flex h-11 items-center px-3 text-sm whitespace-nowrap sm:h-9',
                )}
              >
                {item.label}
              </a>
            </li>
          ))}
        </ul>
      </Scrollspy>
    </nav>
  );
}
