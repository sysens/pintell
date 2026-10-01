import { cn, Frame, FrameHeader, FramePanel, FrameTitle } from '@pintell/ui';
import { useId, type ReactNode } from 'react';

import { Link } from '@/i18n/navigation';

export interface FacetLinkOption {
  key: string;
  label: string;
  /** Locale-free address of the list with this value chosen (or, for "any", cleared). */
  href: string;
  active: boolean;
}

/**
 * One single-choice filter of a market list, as links: every filtered view is
 * an address, so it works without JavaScript and can be shared. The radio
 * mark shows the one-of-many choice; `aria-current` says which one is on.
 */
export function FacetLinkGroup({
  title,
  options,
}: {
  title: string;
  options: readonly FacetLinkOption[];
}) {
  const id = useId();
  if (options.length === 0) {
    return null;
  }
  return (
    <section aria-labelledby={id} className="flex flex-col gap-1 px-2 py-3">
      <h3
        id={id}
        className="text-muted-foreground px-2 pb-1 text-xs font-semibold tracking-[0.04em] uppercase"
      >
        {title}
      </h3>
      <ul className="flex flex-col gap-0.5">
        {options.map((option) => (
          <li key={option.key}>
            <Link
              href={option.href}
              scroll={false}
              aria-current={option.active ? 'true' : undefined}
              className={cn(
                'group focus-visible:ring-ring flex min-h-11 items-center gap-2.5 rounded-md px-2 text-sm transition-colors duration-150 outline-none focus-visible:ring-2 lg:min-h-8',
                option.active
                  ? 'bg-muted text-foreground font-medium'
                  : 'text-foreground hover:bg-muted',
              )}
            >
              <span
                aria-hidden="true"
                className={cn(
                  'flex size-4 shrink-0 items-center justify-center rounded-full border',
                  option.active ? 'border-primary' : 'border-control',
                )}
              >
                {option.active ? <span className="bg-primary size-2 rounded-full" /> : null}
              </span>
              <span className="min-w-0 flex-1 break-words">{option.label}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

/**
 * The filter column of a market list in a ReUI Frame: a title bar with the
 * "clear all" link, and the groups on one panel, divided by hairlines.
 */
export function FacetPanel({
  title,
  clear,
  children,
  className,
}: {
  title: string;
  clear?: { label: string; href: string } | null;
  children: ReactNode;
  className?: string;
}) {
  return (
    <Frame spacing="sm" className={className}>
      <FrameHeader className="flex-row items-center justify-between gap-2">
        <FrameTitle className="text-heading">{title}</FrameTitle>
        {clear === null || clear === undefined ? null : (
          <Link
            href={clear.href}
            scroll={false}
            className="text-foreground focus-visible:ring-ring rounded-sm text-xs font-semibold underline-offset-2 outline-none hover:underline focus-visible:ring-2"
          >
            {clear.label}
          </Link>
        )}
      </FrameHeader>
      <FramePanel className="divide-y p-0">{children}</FramePanel>
    </Frame>
  );
}
