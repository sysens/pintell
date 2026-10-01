'use client';

import { SignOutButton } from '@clerk/nextjs';
import { Alert, AlertDescription, AlertTitle, Button, IconTile } from '@pintell/ui';
import { CircleXIcon, RefreshCwIcon, ServerCrashIcon } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useTransition } from 'react';

import type { ErrorDescription } from '@/lib/api/errors';

/**
 * Shown instead of the console when `GET /v1/me` fails: the API is down, or it refused the
 * session. Nothing of the console renders without a verified permission check.
 */
export function AccessUnavailable({ error }: { error: ErrorDescription }) {
  const t = useTranslations();
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <div role="alert" className="flex w-full max-w-md flex-col gap-6">
      <div className="flex flex-col gap-4">
        <IconTile variant="soft" size="lg" className="text-destructive-foreground">
          <ServerCrashIcon aria-hidden="true" />
        </IconTile>
        <div className="flex flex-col gap-2">
          <h1 className="text-heading text-2xl leading-tight font-semibold tracking-[-0.025em]">
            {t('consoleLayout.accessError.title')}
          </h1>
          <p className="text-muted-foreground text-sm">{t('consoleLayout.accessError.body')}</p>
        </div>
      </div>
      <Alert variant="destructive">
        <CircleXIcon aria-hidden="true" />
        <AlertTitle>
          {error.code === null ? t('errors.client.unexpected') : t(`errors.code.${error.code}`)}
        </AlertTitle>
        {error.requestId === null ? null : (
          <AlertDescription className="font-mono text-xs">
            {t('consoleLayout.failure.reference', { requestId: error.requestId })}
          </AlertDescription>
        )}
      </Alert>
      <div className="flex flex-wrap gap-2">
        <Button
          disabled={pending}
          onClick={() => {
            startTransition(() => {
              router.refresh();
            });
          }}
        >
          <RefreshCwIcon className={pending ? 'animate-spin' : undefined} aria-hidden="true" />
          {t('common.action.retry')}
        </Button>
        <SignOutButton>
          <Button variant="outline">{t('common.action.signOut')}</Button>
        </SignOutButton>
      </div>
    </div>
  );
}
