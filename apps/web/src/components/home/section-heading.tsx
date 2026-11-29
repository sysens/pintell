import { cn } from '@pintell/ui';
import type { ReactNode } from 'react';

/**
 * Renders the `<dim>` part of a two-tone heading message: the first line, in
 * grey, above the rest in the heading colour.
 */
export function dim(chunks: ReactNode): ReactNode {
  return <span className="text-muted-foreground block">{chunks}</span>;
}

/**
 * The heading block of a landing section: a wide uppercase `h2` on the left
 * (usually two-tone, see `dim`), the lead and an optional action on the right.
 */
export function SectionHeading({
  id,
  title,
  lead,
  action,
  className,
}: {
  id: string;
  title: ReactNode;
  lead?: string;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('grid grid-cols-1 gap-6 md:grid-cols-2 md:items-end md:gap-16', className)}>
      <h2
        id={id}
        className="text-display text-heading text-[2rem] sm:text-[2.75rem] lg:text-[3.25rem]"
      >
        {title}
      </h2>
      {lead === undefined && action === undefined ? null : (
        <div className="flex flex-col items-start gap-5">
          {lead === undefined ? null : (
            <p className="text-foreground max-w-xl text-base leading-snug font-medium sm:text-[1.0625rem]">
              {lead}
            </p>
          )}
          {action ?? null}
        </div>
      )}
    </div>
  );
}

/** An outlined pill link with an uppercase mono label, for "view all" actions beside a heading. */
export const sectionLinkClass =
  'label-mono text-heading border-foreground/30 hover:border-foreground focus-visible:ring-ring inline-flex min-h-11 items-center rounded-full border px-5 py-2 transition-colors duration-150 outline-none focus-visible:ring-2 sm:min-h-10';
