'use client';

import type { CSSProperties } from 'react';
import { Toaster as Sonner, toast, type ToasterProps } from 'sonner';

export { toast };
export type { ToasterProps };

type ToasterStyle = CSSProperties & Record<`--${string}`, string>;

/** Sonner reads its palette from these custom properties; point them at the theme tokens. */
const TOASTER_STYLE: ToasterStyle = {
  '--normal-bg': 'var(--popover)',
  '--normal-text': 'var(--popover-foreground)',
  '--normal-border': 'var(--border)',
  '--border-radius': 'calc(var(--radius) + 2px)',
};

/**
 * Toast outlet. Mount once per app. `theme` is passed through from the app's
 * theme state (next-themes) because this package does not own theme switching.
 */
export function Toaster({ theme = 'system', toastOptions, style, ...props }: ToasterProps) {
  return (
    <Sonner
      theme={theme}
      className="toaster group"
      style={{ ...TOASTER_STYLE, ...style }}
      toastOptions={{
        ...toastOptions,
        classNames: {
          toast:
            'group rounded-lg border border-border bg-popover font-sans text-popover-foreground shadow-overlay',
          title: 'text-sm font-semibold text-heading',
          description: 'text-xs text-muted-foreground',
          actionButton: 'rounded-md bg-primary font-semibold text-primary-foreground',
          cancelButton: 'rounded-md bg-muted text-muted-foreground',
          ...toastOptions?.classNames,
        },
      }}
      {...props}
    />
  );
}
