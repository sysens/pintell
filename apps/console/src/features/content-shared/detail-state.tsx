'use client';

import { isApiRequestError } from '@pintell/api-client';
import { Button, EmptyState, Skeleton } from '@pintell/ui';
import { ArrowLeftIcon } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';

import { QueryError } from '@/components/feedback/query-error';

export function BackLink({ href, label }: { href: string; label: string }) {
  return (
    <Button asChild variant="link" size="sm" className="h-auto self-start px-0">
      <Link href={href}>
        <ArrowLeftIcon aria-hidden="true" />
        {label}
      </Link>
    </Button>
  );
}

/**
 * A detail screen before its data is on screen: loading, missing (the API's `not_found`,
 * which retrying cannot fix) or failed with a retry.
 */
export function DetailPending({
  error,
  onRetry,
  header,
}: {
  error: Error | null;
  onRetry: () => void;
  /** Navigation kept on screen in every state (back link, breadcrumb). */
  header?: ReactNode;
}) {
  const tState = useTranslations('common.state');
  const t = useTranslations('consolePipeline.shared');
  let body: ReactNode;
  if (error === null) {
    body = (
      <div className="flex flex-col gap-4" aria-busy="true">
        <Skeleton className="h-10 w-96 max-w-full" />
        <Skeleton className="h-48" />
        <Skeleton className="h-64" />
      </div>
    );
  } else if (isApiRequestError(error) && error.code === 'not_found') {
    body = <EmptyState title={tState('notFoundTitle')} description={t('notFound')} />;
  } else {
    body = <QueryError error={error} onRetry={onRetry} />;
  }
  return (
    <div className="flex flex-col gap-4">
      {header}
      {body}
    </div>
  );
}
