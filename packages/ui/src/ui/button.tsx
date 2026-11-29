import { cva, type VariantProps } from 'class-variance-authority';
import { Slot } from 'radix-ui';
import type { ComponentProps } from 'react';

import { cn } from '../lib/cn.js';

/*
 * One filled primary per view (docs/DESIGN.md): near-black, with white and
 * outline buttons for everything else. `success` carries the status green and
 * is reserved for a real verdict (approve, confirm), never a generic action.
 * `inverse` sits on a near-black band: white in the light theme, and the
 * light primary in the dark theme, where the band is a raised dark surface.
 */
export const buttonVariants = cva(
  "focus-visible:ring-ring focus-visible:ring-offset-background aria-invalid:ring-destructive/40 inline-flex shrink-0 items-center justify-center gap-2 rounded-md text-sm font-medium whitespace-nowrap transition-[color,background-color,border-color,box-shadow] duration-150 ease-out outline-none select-none focus-visible:ring-2 focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 aria-disabled:pointer-events-none aria-disabled:opacity-50 aria-invalid:ring-2 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default: 'bg-primary text-primary-foreground hover:bg-primary-hover shadow-xs',
        secondary: 'bg-secondary text-secondary-foreground hover:bg-accent',
        success:
          'bg-success-foreground hover:bg-success-foreground/90 dark:text-background text-white shadow-xs',
        outline:
          'border-border-strong bg-background text-foreground hover:bg-accent hover:text-accent-foreground border shadow-xs',
        ghost: 'text-foreground hover:bg-accent hover:text-accent-foreground',
        link: 'text-foreground underline-offset-4 hover:underline',
        destructive: 'bg-destructive hover:bg-destructive/90 text-white shadow-xs',
        inverse:
          'bg-background text-foreground hover:bg-muted dark:bg-primary dark:text-primary-foreground dark:hover:bg-primary-hover shadow-xs',
      },
      size: {
        sm: 'h-8 gap-1.5 px-3 text-[0.8125rem]',
        md: 'h-9 px-4',
        lg: 'h-11 px-5 text-[0.9375rem]',
        xl: 'h-12 px-6 text-base',
        icon: 'size-9',
        'icon-sm': 'size-8',
      },
      /*
       * `pill`: the landing pages' button, fully rounded with an uppercase mono
       * label. Listed last, so its type size wins over the size's.
       */
      shape: {
        default: '',
        pill: 'rounded-full font-mono text-[0.71875rem] font-medium tracking-[0.03em] uppercase',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'md',
      shape: 'default',
    },
  },
);

export type ButtonVariant = NonNullable<VariantProps<typeof buttonVariants>['variant']>;
export type ButtonSize = NonNullable<VariantProps<typeof buttonVariants>['size']>;

export interface ButtonProps extends ComponentProps<'button'>, VariantProps<typeof buttonVariants> {
  /** Render the single child (e.g. a Next `Link`) with button styling instead of a `<button>`. */
  asChild?: boolean;
}

/**
 * Action button. Defaults to `type="button"` so a button placed inside a form
 * never submits it by accident; pass `type="submit"` where submitting is meant.
 * Icon-only buttons (`size="icon"`) must be given an `aria-label`.
 */
export function Button({
  className,
  variant,
  size,
  shape,
  asChild = false,
  type,
  ...props
}: ButtonProps) {
  const classes = cn(buttonVariants({ variant, size, shape, className }));
  if (asChild) {
    return <Slot.Root data-slot="button" className={classes} {...props} />;
  }
  return <button data-slot="button" type={type ?? 'button'} className={classes} {...props} />;
}
