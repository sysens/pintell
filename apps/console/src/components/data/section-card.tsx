import { cn, Frame, FrameDescription, FrameHeader, FramePanel } from '@pintell/ui';
import type { ReactNode } from 'react';

export interface SectionCardProps {
  title: ReactNode;
  description?: ReactNode;
  /** Buttons or links at the right of the title. */
  actions?: ReactNode;
  /** A small icon (an `IconTile`) before the title. */
  icon?: ReactNode;
  children: ReactNode;
  className?: string;
  contentClassName?: string;
  /** Tables fill the panel edge to edge. */
  flush?: boolean;
}

/**
 * A titled panel of a console screen, drawn as a ReUI Frame: the title bar sits on the
 * frame's muted band and the content on the white panel inside it. Its title is an `h2`
 * under the page's `h1`. Tables inside a `flush` panel lose their own border.
 */
export function SectionCard({
  title,
  description,
  actions,
  icon,
  children,
  className,
  contentClassName,
  flush = false,
}: SectionCardProps) {
  return (
    <Frame spacing="sm" data-section-card="" className={cn('min-w-0', className)}>
      <FrameHeader className="flex-row flex-wrap items-center justify-between gap-x-4 gap-y-2 py-2">
        <div className="flex min-w-0 items-center gap-2.5">
          {icon}
          <div className="flex min-w-0 flex-col gap-0.5">
            <h2 className="text-heading text-sm leading-5 font-semibold">{title}</h2>
            {description ? (
              <FrameDescription className="text-[0.8125rem] leading-snug">
                {description}
              </FrameDescription>
            ) : null}
          </div>
        </div>
        {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
      </FrameHeader>
      <FramePanel
        className={cn(
          flush &&
            'p-0 [&>[data-slot=data-table]]:rounded-none [&>[data-slot=data-table]]:border-0 [&>[data-slot=data-table]]:shadow-none',
          contentClassName,
        )}
      >
        {children}
      </FramePanel>
    </Frame>
  );
}
