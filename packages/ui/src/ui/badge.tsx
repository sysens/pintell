import { cva, type VariantProps } from 'class-variance-authority';
import { Slot } from 'radix-ui';
import type { ComponentProps } from 'react';

import { cn } from '../lib/cn.js';

/*
 * ReUI Badge (reui.io/docs/components/badge), vendored: the classes are ReUI's,
 * reading the status pairs in tokens.css. The notice-stage names used across
 * the product (`open`, `closing-soon`, `closed`, `awarded`) are aliases of
 * ReUI's light variants, so a stage always looks like its status.
 */
const PRIMARY_LIGHT =
  'border-primary/10 bg-primary/10 text-primary dark:border-primary/25 dark:bg-primary/15 dark:text-primary';
const WARNING_LIGHT =
  'border-warning/15 bg-warning/10 text-warning-foreground dark:border-warning/25 dark:bg-warning/15 dark:text-warning';
const SUCCESS_LIGHT =
  'border-success/15 bg-success/10 text-success-foreground dark:border-success/25 dark:bg-success/15 dark:text-success';
const INFO_LIGHT =
  'border-info/15 bg-info/10 text-info-foreground dark:border-info/25 dark:bg-info/15 dark:text-info';
const DESTRUCTIVE_LIGHT =
  'border-destructive/15 bg-destructive/10 text-destructive-foreground dark:border-destructive/25 dark:bg-destructive/15 dark:text-destructive';
const INVERT_LIGHT =
  'border-invert/15 bg-invert/10 text-foreground dark:border-invert/45 dark:bg-invert/35 dark:text-invert-foreground';
const OUTLINE_BASE = 'bg-background border-border dark:bg-input/30';

export const badgeVariants = cva(
  [
    'relative inline-flex w-fit shrink-0 items-center justify-center border border-transparent font-medium whitespace-nowrap transition-shadow outline-none',
    'focus-visible:ring-ring focus-visible:ring-offset-background focus-visible:ring-2 focus-visible:ring-offset-1 disabled:pointer-events-none disabled:opacity-50',
    '[&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*=size-])]:size-3',
  ],
  {
    variants: {
      variant: {
        default: 'bg-primary text-primary-foreground',
        outline: 'border-border dark:bg-input/32 bg-transparent',
        secondary: 'bg-secondary text-secondary-foreground',
        info: 'bg-info text-background',
        success: 'bg-success text-white',
        warning: 'bg-warning text-white',
        destructive: 'bg-destructive text-white',
        focus: 'bg-focus text-primary-foreground',
        invert: 'bg-invert text-invert-foreground',
        'primary-light': PRIMARY_LIGHT,
        'warning-light': WARNING_LIGHT,
        'success-light': SUCCESS_LIGHT,
        'info-light': INFO_LIGHT,
        'destructive-light': DESTRUCTIVE_LIGHT,
        'invert-light': INVERT_LIGHT,
        'primary-outline': `${OUTLINE_BASE} text-primary`,
        'warning-outline': `${OUTLINE_BASE} text-warning-foreground`,
        'success-outline': `${OUTLINE_BASE} text-success-foreground`,
        'info-outline': `${OUTLINE_BASE} text-info-foreground`,
        'destructive-outline': `${OUTLINE_BASE} text-destructive-foreground`,
        open: SUCCESS_LIGHT,
        'closing-soon': WARNING_LIGHT,
        closed: 'border-border bg-muted text-muted-foreground',
        awarded: INVERT_LIGHT,
      },
      size: {
        xs: 'h-4 min-w-4 gap-1 px-1 py-0.25 text-[0.6rem] leading-none',
        sm: 'h-4.5 min-w-4.5 gap-1 px-1 py-0.25 text-[0.625rem] leading-none',
        default: 'h-5 min-w-5 gap-1 px-1.5 py-0.5 text-xs',
        lg: 'h-5.5 min-w-5.5 gap-1 px-1.5 py-0.5 text-xs',
        xl: 'h-6 min-w-6 gap-1.5 px-2 py-0.75 text-sm',
      },
      /** `default`: the product radius. `full`: a pill. */
      radius: {
        default: 'rounded-sm',
        full: 'rounded-full',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
      radius: 'default',
    },
  },
);

export type BadgeVariant = NonNullable<VariantProps<typeof badgeVariants>['variant']>;

export interface BadgeProps extends ComponentProps<'span'>, VariantProps<typeof badgeVariants> {
  asChild?: boolean;
}

export function Badge({ className, variant, size, radius, asChild = false, ...props }: BadgeProps) {
  const Comp = asChild ? Slot.Root : 'span';
  return (
    <Comp
      data-slot="badge"
      className={cn(badgeVariants({ variant, size, radius }), className)}
      {...props}
    />
  );
}
