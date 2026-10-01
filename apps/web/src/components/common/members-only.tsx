import { Button } from '@pintell/ui';
import { LockIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { Link } from '@/i18n/navigation';
import type { AccessCode } from '@/lib/api/errors';
import { routes } from '@/lib/routes';

/**
 * Shown where the API answered "members only". Signed-out visitors get the way
 * in; members of an unconfirmed organization get the waiting room.
 */
export function MembersOnly({ access, returnTo }: { access: AccessCode; returnTo: string }) {
  const t = useTranslations('webLayout.membersOnly');
  const pending =
    access === 'organization_pending' ||
    access === 'organization_rejected' ||
    access === 'organization_required' ||
    access === 'permission_denied';
  const signIn = `${routes.signIn}?${new URLSearchParams({ redirect_url: returnTo }).toString()}`;
  return (
    <section className="bg-card shadow-card flex flex-col items-start gap-3 rounded-md border p-6">
      <h2 className="flex items-center gap-2 text-lg">
        <LockIcon aria-hidden="true" className="size-5" />
        {pending ? t('pendingTitle') : t('title')}
      </h2>
      <p className="text-muted-foreground max-w-2xl text-sm">
        {pending ? t('pendingBody') : t('body')}
      </p>
      {pending ? (
        <Button asChild variant="outline">
          <Link href={access === 'organization_required' ? routes.onboarding : routes.accessCheck}>
            {t('pendingLink')}
          </Link>
        </Button>
      ) : (
        <div className="flex flex-wrap gap-2">
          <Button asChild>
            <Link href={signIn}>{t('signIn')}</Link>
          </Button>
          <Button asChild variant="outline">
            <Link href={routes.signUp}>{t('register')}</Link>
          </Button>
        </div>
      )}
    </section>
  );
}
