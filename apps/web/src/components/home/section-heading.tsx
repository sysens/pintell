import { cn } from '@pintell/ui';
import type { ReactNode } from 'react';

/** The heading block of a landing section: `h2`, a short lead and an optional link at the right. */
export function SectionHeading({
  id,
  title,
  lead,
  action,
  className,
}: {
  id: string;
  title: string;
  lead?: string;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'flex flex-col gap-4 md:flex-row md:items-end md:justify-between md:gap-10',
        className,
      )}
    >
      <div className="flex max-w-2xl flex-col gap-2.5">
        <h2 id={id} className="text-[1.75rem] leading-[1.1] tracking-[-0.03em] sm:text-[2.25rem]">
          {title}
        </h2>
        {lead === undefined ? null : (
          <p className="text-muted-foreground text-[0.9375rem] leading-relaxed">{lead}</p>
        )}
      </div>
      {action === undefined ? null : <div className="shrink-0">{action}</div>}
    </div>
  );
}

/** A quiet text link with an arrow, for "view all" actions beside a heading. */
export const sectionLinkClass =
  'text-foreground focus-visible:ring-ring inline-flex min-h-11 items-center gap-1.5 rounded-sm text-sm font-semibold underline-offset-4 outline-none hover:underline focus-visible:ring-2 sm:min-h-0';
