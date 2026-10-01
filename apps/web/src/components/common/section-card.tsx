import { cn, Frame, FrameHeader, FramePanel } from '@pintell/ui';
import type { ComponentProps, ReactNode } from 'react';

export interface SectionCardProps extends Omit<ComponentProps<'section'>, 'title'> {
  title: ReactNode;
  /** Heading level within the page outline. */
  headingLevel?: 2 | 3;
  /** Controls at the right end of the card header (a "View all" link). */
  action?: ReactNode;
  /** Remove the body padding, for tables and lists that draw their own. */
  flush?: boolean;
}

/**
 * A titled block in a ReUI Frame, the same look as the tender page's panels:
 * the heading sits on the frame's muted shell, the content on the white panel
 * inside it.
 */
export function SectionCard({
  title,
  headingLevel = 2,
  action,
  flush = false,
  className,
  children,
  ...props
}: SectionCardProps) {
  const Heading = headingLevel === 2 ? 'h2' : 'h3';
  return (
    <section className={cn('text-card-foreground min-w-0', className)} {...props}>
      <Frame spacing="sm" className="h-full">
        <FrameHeader className="min-h-9 flex-row flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
          <Heading className="text-heading [&>svg]:text-muted-foreground flex items-center gap-2 text-[0.9375rem] font-semibold [&>svg]:size-4 [&>svg]:shrink-0">
            {title}
          </Heading>
          {action}
        </FrameHeader>
        <FramePanel className={cn(flush && 'p-0')}>{children}</FramePanel>
      </Frame>
    </section>
  );
}
