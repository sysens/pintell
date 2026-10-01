'use client';

import * as Sentry from '@sentry/nextjs';
import { Button, ErrorState } from '@pintell/ui';
import { useTranslations } from 'next-intl';
import { useEffect } from 'react';

import { Container } from '@/components/layout/container';
import { Link } from '@/i18n/navigation';
import { routes } from '@/lib/routes';

/**
 * Boundary for every page under a locale. Server errors arrive without their
 * message (Next.js strips it); `digest` is the key to the server log and Sentry,
 * so it is shown as the reference a user can quote to support.
 */
export default function LocaleError({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  const t = useTranslations('webLayout.errorPage');
  const common = useTranslations('common');
  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);
  return (
    <div className="bg-canvas flex flex-1">
      <Container className="flex max-w-3xl flex-col gap-4 py-16 lg:py-24">
        <p className="text-destructive-foreground text-center text-xs font-semibold tracking-[0.06em] uppercase">
          {t('eyebrow')}
        </p>
        <ErrorState
          title={t('title')}
          description={t('body')}
          retryLabel={common('action.retry')}
          onRetry={retry}
          reference={
            error.digest === undefined ? undefined : t('reference', { digest: error.digest })
          }
          action={
            <>
              <Button asChild variant="ghost">
                <Link href={routes.tenders}>{t('tenders')}</Link>
              </Button>
              <Button asChild variant="ghost">
                <Link href={routes.home}>{t('home')}</Link>
              </Button>
            </>
          }
        />
      </Container>
    </div>
  );
}
