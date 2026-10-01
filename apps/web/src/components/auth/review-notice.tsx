import type { AccountType } from '@pintell/contracts';
import { Alert, AlertDescription, AlertTitle } from '@pintell/ui';
import { ClockIcon, XCircleIcon } from 'lucide-react';
import { getTranslations } from 'next-intl/server';

import type { ReviewState } from '@/lib/auth/member-access';

/**
 * Above the sign-in form after a refused session: the organization (or the
 * expert account) is still in review, or was turned down, so signing in is
 * not possible yet.
 */
export async function ReviewNotice({
  state,
  accountType,
  contactEmail,
}: {
  state: ReviewState;
  accountType: AccountType;
  contactEmail: string | undefined;
}) {
  const t = await getTranslations('webAuth.review');
  const expert = accountType === 'expert';
  const title = t(expert ? `expert.${state}Title` : `${state}Title`);
  const body = t(expert ? `expert.${state}Body` : `${state}Body`);
  const contact =
    contactEmail === undefined
      ? null
      : { href: `mailto:${contactEmail}`, label: t('contact', { email: contactEmail }) };
  const Icon = state === 'rejected' ? XCircleIcon : ClockIcon;
  return (
    <Alert
      role="alert"
      variant={state === 'rejected' ? 'destructive' : 'default'}
      className="max-w-md"
    >
      <Icon aria-hidden="true" />
      <AlertTitle className="line-clamp-none">{title}</AlertTitle>
      <AlertDescription>
        <p>{body}</p>
        {contact === null ? null : (
          <a
            href={contact.href}
            className="text-foreground decoration-border-strong hover:decoration-foreground font-medium underline underline-offset-4"
          >
            {contact.label}
          </a>
        )}
      </AlertDescription>
    </Alert>
  );
}
