'use client';

import { Button, IconTile } from '@pintell/ui';
import { ChartNoAxesColumnIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { useConsent } from '@/components/providers/consent-provider';
import { Link } from '@/i18n/navigation';
import { routes } from '@/lib/routes';

/**
 * Asks once for permission to count page views, only on deployments that
 * collect statistics and never for browsers that send Do Not Track. A card
 * floating in the corner, so it covers content briefly instead of pushing it down.
 */
export function ConsentBanner() {
  const t = useTranslations('webLayout.consent');
  const { available, doNotTrack, state, decide } = useConsent();
  if (!available || doNotTrack || state !== 'unset') {
    return null;
  }
  return (
    <section
      aria-label={t('label')}
      className="bg-card text-card-foreground shadow-overlay fixed inset-x-3 bottom-3 z-50 flex flex-col gap-4 rounded-xl border p-5 sm:inset-x-auto sm:bottom-6 sm:left-6 sm:max-w-md print:hidden"
    >
      <div className="flex items-start gap-3">
        <IconTile variant="soft" size="sm" aria-hidden="true">
          <ChartNoAxesColumnIcon />
        </IconTile>
        <div className="flex flex-col gap-1 text-sm">
          <p className="text-heading font-display font-semibold">{t('title')}</p>
          <p className="text-muted-foreground leading-relaxed">
            {t('body')}{' '}
            <Link
              href={routes.privacy}
              className="text-foreground decoration-border-strong hover:decoration-foreground font-medium underline underline-offset-4"
            >
              {t('privacyLink')}
            </Link>
          </p>
        </div>
      </div>
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button
          variant="outline"
          className="h-11 sm:h-9"
          onClick={() => {
            decide('denied');
          }}
        >
          {t('decline')}
        </Button>
        <Button
          className="h-11 sm:h-9"
          onClick={() => {
            decide('granted');
          }}
        >
          {t('accept')}
        </Button>
      </div>
    </section>
  );
}
