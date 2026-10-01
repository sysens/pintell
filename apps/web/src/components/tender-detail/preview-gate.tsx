import { Button, IconTile } from '@pintell/ui';
import { CircleCheckIcon, LockIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { Link } from '@/i18n/navigation';
import { routes } from '@/lib/routes';

import { PanelFrame } from './panel-frame';

/**
 * What an anonymous visitor (or a member whose organization is not confirmed
 * yet) sees instead of the member panels: what membership adds, and the way in.
 */
export function PreviewGate({
  viewer,
  returnTo,
}: {
  viewer: 'anonymous' | 'pending';
  returnTo: string;
}) {
  const t = useTranslations('webTenders.preview');
  const sections = useTranslations('webTenders.sections');
  const benefits = [
    t('structured'),
    t('body'),
    t('contacts'),
    t('tor'),
    t('project'),
    t('award'),
    t('compliance'),
  ];
  const lock = (
    <IconTile aria-hidden="true" variant="soft" size="lg" className="text-primary shrink-0">
      <LockIcon />
    </IconTile>
  );
  if (viewer === 'pending') {
    return (
      <PanelFrame id="access" title={sections('access')} panelClassName="flex gap-4">
        {lock}
        <div className="flex flex-col gap-3">
          <p className="text-heading font-display text-base font-semibold">{t('pendingTitle')}</p>
          <p className="text-sm leading-relaxed">{t('pendingBody')}</p>
          <Button asChild variant="outline" className="w-fit max-sm:h-11">
            <Link href={routes.accessCheck}>{t('pendingLink')}</Link>
          </Button>
        </div>
      </PanelFrame>
    );
  }
  const signIn = `${routes.signIn}?${new URLSearchParams({ redirect_url: returnTo }).toString()}`;
  return (
    <PanelFrame
      id="access"
      title={sections('access')}
      panelClassName="flex flex-col gap-5 sm:flex-row"
    >
      {lock}
      <div className="flex min-w-0 flex-col gap-4">
        <div className="flex flex-col gap-1">
          <p className="text-heading font-display text-base font-semibold">{t('title')}</p>
          <p className="text-muted-foreground text-sm">{t('lead')}</p>
        </div>
        <ul className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
          {benefits.map((benefit) => (
            <li key={benefit} className="flex gap-2">
              <CircleCheckIcon
                aria-hidden="true"
                className="text-success-foreground mt-0.5 size-4 shrink-0"
              />
              {benefit}
            </li>
          ))}
        </ul>
        <div className="flex flex-wrap gap-2">
          <Button asChild className="max-sm:h-11">
            <Link href={signIn}>{t('signIn')}</Link>
          </Button>
          <Button asChild variant="outline" className="max-sm:h-11">
            <Link href={routes.signUp}>{t('register')}</Link>
          </Button>
        </div>
      </div>
    </PanelFrame>
  );
}
