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
 * The Pintell monogram: a sheared `p` bowl with its counter cut out, the dot of
 * the `i` above right and its stem foot below left. Drawn with `currentColor`,
 * so one shape serves both themes and inherits whatever text colour surrounds it.
 */
export function BrandMark({ size = 28, title, className, ...props }: BrandMarkProps) {
  return (
    <svg
      viewBox="0 0 100 100"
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
      {/* The drawing spans 15.6-90.6 across and 16-80.7 down; the shift centres it in the box. */}
      <g transform="translate(-3.1 1.65)">
        <path d="M77.4 16 H90.6 L84.1 28.6 H70.9 Z" />
        <path
          fillRule="evenodd"
          d="M40.6 32 H85.4 L73.9 54.3 C71.1 59.8 65.4 63.3 59.2 63.3 H23.2 L34.7 41 C37.5 35.5 43.2 32 49.4 32 Z M45.6 42.6 L40.1 53.2 H58.9 C61.3 53.2 63.5 51.9 64.6 49.7 L68.3 42.6 Z"
        />
        <path d="M22.1 68.1 H35.3 L28.8 80.7 H15.6 Z" />
      </g>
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
