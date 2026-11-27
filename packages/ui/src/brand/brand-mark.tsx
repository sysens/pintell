import type { ComponentProps } from 'react';

import { cn } from '../lib/cn.js';
import { BRAND_NAME } from './brand-name.js';

export interface BrandMarkProps extends Omit<ComponentProps<'svg'>, 'children'> {
  /** Rendered width and height. */
  size?: number | string;
  /** Accessible name. Set only where the mark stands alone; beside the wordmark it is decorative. */
  title?: string;
}

/**
 * The disc, which fills the 1000-unit box, with both legs of the π cut out of
 * it: each leg runs out through the rim, so the outline is one loop from the
 * right leg round the top to the left leg and back along the rim between them.
 * Both legs are one stroke wide (141.2); the left one leans 1 in 3.
 */
const DISC =
  'M697.6 959.3A500 500 0 1 0 162.5 868.91V854.17A120 120 0 0 1 168.66 816.23L281.4 478H430.1L274.08 946.05A500 500 0 0 0 630.05 982.79A141.2 141.2 0 0 1 556.4 858.8V478H697.6Z';
/** The bar of the π, a hole in the disc: two opposite corners are quarter circles as tall as the bar. */
const BAR = 'M136.5 444.5A185.5 185.5 0 0 1 322 259H863.5A185.5 185.5 0 0 1 678 444.5Z';

/**
 * The Pintell mark: a π cut out of a disc, its legs running out through the
 * rim. Drawn with `currentColor`, so one shape serves both themes and inherits
 * whatever text colour surrounds it; the π shows whatever lies behind the mark.
 */
export function BrandMark({ size = 28, title, className, ...props }: BrandMarkProps) {
  return (
    <svg
      viewBox="0 0 1000 1000"
      width={size}
      height={size}
      fill="currentColor"
      role={title ? 'img' : undefined}
      aria-hidden={title ? undefined : true}
      aria-label={title}
      focusable="false"
      className={cn('shrink-0', className)}
      {...props}
    >
      {title ? <title>{title}</title> : null}
      <path fillRule="evenodd" d={`${DISC}${BAR}`} />
    </svg>
  );
}

export interface BrandLogoProps extends ComponentProps<'span'> {
  /** Mark size in pixels; the wordmark scales with the surrounding font size. */
  markSize?: number;
}

/** Mark and wordmark side by side, for headers and footers. */
export function BrandLogo({ markSize = 28, className, ...props }: BrandLogoProps) {
  return (
    <span
      data-slot="brand-logo"
      className={cn('text-heading inline-flex items-center gap-2 text-lg font-bold', className)}
      {...props}
    >
      <BrandMark size={markSize} />
      <span className="leading-none tracking-tight">{BRAND_NAME}</span>
    </span>
  );
}
