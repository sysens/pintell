'use client';

import type { Quota } from '@pintell/contracts';
import { Alert, AlertDescription } from '@pintell/ui';
import { CircleAlertIcon } from 'lucide-react';
import { useLocale, useTimeZone, useTranslations } from 'next-intl';

import { formatInstant } from '@/lib/format/dates';
import { formatNumber } from '@/lib/format/numbers';

/** The allowance left this period, or — when it ran out — when it comes back. */
export function QuotaNote({ quota, exhausted }: { quota: Quota | null; exhausted: boolean }) {
  const t = useTranslations('webChat.quota');
  const locale = useLocale();
  // The provider always sets the request's zone; Tashkent is the product's home market.
  const timeZone = useTimeZone() ?? 'Asia/Tashkent';
  if (quota === null) {
    return null;
  }
  const resets = formatInstant(quota.resetsAt, locale, timeZone).date;
  if (exhausted || quota.remaining === 0) {
    return (
      <Alert variant="destructive" role="alert" className="text-xs">
        <CircleAlertIcon aria-hidden="true" />
        <AlertDescription className="text-foreground">
          {t('exhausted', { date: resets })}
        </AlertDescription>
      </Alert>
    );
  }
  if (quota.remaining === null || quota.limit === null) {
    return <p className="text-muted-foreground px-1 text-[0.6875rem]">{t('unlimited')}</p>;
  }
  return (
    <p className="text-muted-foreground px-1 text-[0.6875rem] tabular-nums">
      {t('remaining', {
        remaining: formatNumber(quota.remaining, locale),
        limit: formatNumber(quota.limit, locale),
        date: resets,
      })}
    </p>
  );
}
