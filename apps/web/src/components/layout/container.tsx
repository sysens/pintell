import { cn } from '@pintell/ui';
import type { ComponentProps } from 'react';

/**
 * The page column: `max-w-page` (1792px) centred, with a gutter that grows to
 * 64px on wide screens, so the site runs close to the window edges as the
 * public-site style asks rather than in a narrow centred strip.
 */
export function Container({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      className={cn('max-w-page mx-auto w-full px-4 sm:px-6 lg:px-10 2xl:px-16', className)}
      {...props}
    />
  );
}
