import { cn, Frame, FrameFooter, FrameHeader, FramePanel } from '@pintell/ui';
import type { ComponentProps, ReactNode } from 'react';

export interface PanelFrameProps extends Omit<ComponentProps<'section'>, 'title'> {
  title: ReactNode;
  /** Heading level within the page outline. */
  headingLevel?: 2 | 3;
  /** A lucide icon before the title. */
  icon?: ReactNode;
  /** One line under the title. */
  description?: ReactNode;
  /** Controls at the right end of the header (a count, a switch, a link). */
  action?: ReactNode;
  footer?: ReactNode;
  /** Remove the panel padding, for lists and tables that draw their own. */
  flush?: boolean;
  panelClassName?: string;
}

/**
 * A titled content block in a ReUI Frame: the header sits on the frame's
 * muted shell, the content on the white panel inside it. With an `id` the
 * section is named by its heading and can be a scrollspy target.
 */
export function PanelFrame({
  title,
  headingLevel = 2,
  icon,
  description,
  action,
  footer,
  flush = false,
  panelClassName,
  id,
  className,
  children,
  ...props
}: PanelFrameProps) {
  const Heading = headingLevel === 2 ? 'h2' : 'h3';
  const headingId = id === undefined ? undefined : `${id}-title`;
  return (
    <section
      id={id}
      aria-labelledby={headingId}
      className={cn('min-w-0 scroll-mt-20', className)}
      {...props}
    >
      <Frame spacing="sm">
        <FrameHeader className="flex-row flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
          <div className="flex min-w-0 flex-col gap-0.5">
            <Heading
              id={headingId}
              className="text-heading [&>svg]:text-muted-foreground flex items-center gap-2 text-[0.9375rem] font-semibold [&>svg]:size-4 [&>svg]:shrink-0"
            >
              {icon}
              {title}
            </Heading>
            {description ? (
              <p className="text-muted-foreground text-xs leading-relaxed">{description}</p>
            ) : null}
          </div>
          {action}
        </FrameHeader>
        <FramePanel className={cn(flush && 'p-0', panelClassName)}>{children}</FramePanel>
        {footer ? (
          <FrameFooter className="text-muted-foreground text-xs">{footer}</FrameFooter>
        ) : null}
      </Frame>
    </section>
  );
}
