'use client';

import { Button, Skeleton } from '@pintell/ui';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';

import { useApiErrorMessage } from '@/lib/api/browser';

export interface PanelStateProps<T> {
  data: T | undefined;
  error: Error | null;
  onRetry: () => void;
  children: (data: T) => ReactNode;
  /** Skeleton rows while loading. */
  rows?: number;
}

/** A panel's three states: loading skeleton, translated error with retry, content. */
export function PanelState<T>({ data, error, onRetry, children, rows = 3 }: PanelStateProps<T>) {
  const common = useTranslations('common.action');
  const describe = useApiErrorMessage();
  if (data !== undefined) {
    return <>{children(data)}</>;
  }
  if (error !== null) {
    return (
      <div role="alert" className="flex flex-col items-start gap-2 text-sm">
        <p className="text-destructive">{describe(error)}</p>
        <Button variant="outline" size="sm" onClick={onRetry}>
          {common('retry')}
        </Button>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-2" aria-busy="true">
      {Array.from({ length: rows }, (_, index) => (
        <Skeleton key={index} className="h-14 w-full" />
      ))}
    </div>
  );
}
