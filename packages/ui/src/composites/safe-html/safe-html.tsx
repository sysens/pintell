'use client';

import { useMemo, useSyncExternalStore, type ReactNode } from 'react';

import { cn } from '../../lib/cn.js';
import { htmlToReact } from './html-to-react.js';

export interface SafeHtmlProps {
  /** Upstream HTML (already sanitised server-side; this is the second, independent layer). */
  html: string | null | undefined;
  className?: string;
  /** Rendered when `html` is blank, e.g. a translated "no text published" note. */
  empty?: ReactNode;
  /**
   * Rendered during server rendering and hydration, before DOMParser is
   * available. Pass a plain-text rendition when the markup must be in the
   * server HTML (search engines); defaults to nothing.
   */
  fallback?: ReactNode;
}

function subscribe(): () => void {
  return () => undefined;
}

function isClientSnapshot(): boolean {
  return true;
}

function isServerSnapshot(): boolean {
  return false;
}

/**
 * Renders upstream HTML without `dangerouslySetInnerHTML`, through the allow-list
 * in `html-to-react`. Output is styled by the `.rich-text` rules in the theme.
 */
export function SafeHtml({ html, className, empty = null, fallback = null }: SafeHtmlProps) {
  // False on the server and during hydration, true afterwards: parsing waits
  // for the browser without a hydration mismatch.
  const isClient = useSyncExternalStore(subscribe, isClientSnapshot, isServerSnapshot);
  const source = html?.trim() ?? '';
  const nodes = useMemo(
    () => (isClient && source !== '' ? htmlToReact(source, window.location.origin) : null),
    [isClient, source],
  );

  if (source === '') {
    return <>{empty}</>;
  }
  return (
    <div data-slot="safe-html" className={cn('rich-text', className)}>
      {isClient ? nodes : fallback}
    </div>
  );
}
