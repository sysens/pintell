import { cn } from '@pintell/ui';
import type { ComponentProps } from 'react';

/** The page column: `max-w-page` centred, with the site gutter. */
export function Container({ className, ...props }: ComponentProps<'div'>) {
  return <div className={cn('max-w-page mx-auto w-full px-4 sm:px-6', className)} {...props} />;
}
