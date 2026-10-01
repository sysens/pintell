import { cn } from '@pintell/ui';
import { ChevronDownIcon } from 'lucide-react';
import type { ComponentProps } from 'react';

/**
 * A native select drawn like the design system's Input (hairline shadow,
 * primary focus ring), with its own chevron. Native on purpose: it submits
 * with a plain form, works without JavaScript and uses the phone's picker.
 */
export function NativeSelect({
  className,
  wrapperClassName,
  ...props
}: ComponentProps<'select'> & { wrapperClassName?: string }) {
  return (
    <span className={cn('relative inline-flex min-w-0', wrapperClassName)}>
      <select
        className={cn(
          'border-input bg-background text-foreground h-9 w-full min-w-0 appearance-none rounded-md border py-1 pr-8 pl-3 text-sm shadow-xs transition-[color,border-color,box-shadow] duration-150 outline-none',
          'focus-visible:border-primary focus-visible:ring-primary/20 focus-visible:ring-3',
          'aria-invalid:border-destructive aria-invalid:ring-destructive/20 disabled:cursor-not-allowed disabled:opacity-60 aria-invalid:ring-3',
          className,
        )}
        {...props}
      />
      <ChevronDownIcon
        aria-hidden="true"
        className="text-muted-foreground pointer-events-none absolute top-1/2 right-2.5 size-4 -translate-y-1/2"
      />
    </span>
  );
}
