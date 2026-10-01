'use client';

import { cn } from '@pintell/ui';
import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useTransition,
  type ReactNode,
} from 'react';

import { useRouter } from '@/i18n/navigation';
import { tendersHref, updateTenderQuery, type TenderQuery } from '@/lib/tenders/filters';

interface TenderListNavigation {
  query: TenderQuery;
  /** True while the list for a new filter state is being rendered on the server. */
  pending: boolean;
  /**
   * Applies a change (page resets to 1) by navigating to the list's new URL;
   * `replace` keeps it out of the history (search-as-you-type).
   */
  apply: (patch: Partial<TenderQuery>, options?: { replace?: boolean }) => void;
}

const NavigationContext = createContext<TenderListNavigation | null>(null);

export function useTenderListNavigation(): TenderListNavigation {
  const value = useContext(NavigationContext);
  if (value === null) {
    throw new Error('useTenderListNavigation must be used inside <TenderListNavigationProvider>');
  }
  return value;
}

/**
 * The URL is the list's only state: every control builds the next URL and
 * navigates to it inside a transition, so the current results stay on screen
 * (dimmed) until the server has rendered the new ones. The scroll position is
 * kept, because filters sit beside the results, not above them.
 */
export function TenderListNavigationProvider({
  query,
  children,
}: {
  query: TenderQuery;
  children: ReactNode;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const apply = useCallback(
    (patch: Partial<TenderQuery>, options?: { replace?: boolean }) => {
      const href = tendersHref(updateTenderQuery(query, patch));
      startTransition(() => {
        if (options?.replace === true) {
          router.replace(href, { scroll: false });
        } else {
          router.push(href, { scroll: false });
        }
      });
    },
    [query, router],
  );
  const value = useMemo(() => ({ query, pending, apply }), [query, pending, apply]);
  return <NavigationContext value={value}>{children}</NavigationContext>;
}

/** Wraps the results: marked busy and dimmed while a new filter state loads. */
export function ResultsRegion({
  updatingLabel,
  children,
}: {
  updatingLabel: string;
  children: ReactNode;
}) {
  const { pending } = useTenderListNavigation();
  return (
    <div
      aria-busy={pending}
      className={cn('flex flex-col gap-4 transition-opacity', pending && 'opacity-60')}
    >
      <p role="status" className="sr-only">
        {pending ? updatingLabel : ''}
      </p>
      {children}
    </div>
  );
}
