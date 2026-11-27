import { cn } from '@pintell/ui';
import type { ReactNode } from 'react';

/**
 * The filter column beside a result list. On wide screens it stays in view
 * below the sticky site header while the list scrolls; a panel taller than the
 * window scrolls on its own and does not hand the scroll on to the page.
 */
export function FilterSidebar({
  label,
  className,
  children,
}: {
  label: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <aside
      aria-label={label}
      className={cn(
        'lg:sticky lg:top-20 lg:max-h-[calc(100dvh-6rem)] lg:[scrollbar-width:thin] lg:overflow-y-auto lg:overscroll-contain',
        className,
      )}
    >
      {children}
    </aside>
  );
}
