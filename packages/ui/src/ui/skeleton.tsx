import type { ComponentProps } from 'react';

import { cn } from '../lib/cn.js';

/** Loading placeholder. Hidden from assistive technology; announce loading on the container instead. */
export function Skeleton({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      data-slot="skeleton"
      aria-hidden="true"
      className={cn('bg-muted skeleton-shimmer rounded-md motion-reduce:animate-none', className)}
      {...props}
    />
  );
}
