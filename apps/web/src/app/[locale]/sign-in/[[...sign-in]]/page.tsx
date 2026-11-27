import { SignIn } from '@clerk/nextjs';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { AuthShell } from '@/components/auth/auth-shell';
import { ReviewNotice } from '@/components/auth/review-notice';
import { serverEnv } from '@/env/server';
import { siteClosed } from '@/env/site-gate';
import { withLocale } from '@/i18n/locale-path';
import { resolveLocale } from '@/i18n/params';
import {
  accessCheckPath,
  reviewAccountOf,
  reviewStateOf,
  safeReturnTo,
} from '@/lib/auth/member-routes';
import { routes } from '@/lib/routes';
import { pageMetadata } from '@/lib/seo/metadata';

export async function generateMetadata({
  params,
}: PageProps<'/[locale]/sign-in/[[...sign-in]]'>): Promise<Metadata> {
  const locale = await resolveLocale(params);
  const t = await getTranslations({ locale, namespace: 'webAuth.signIn' });
  return pageMetadata({
    locale,
    path: routes.signIn,
    title: t('metaTitle'),
    description: t('lead'),
    noIndex: true,
  });
}

/**
 * Clerk's sign-in flow. Every sign-in continues through the access check,
 * which lets confirmed members on to `redirect_url` (else their dashboard) and
 * signs members of an unconfirmed organization out again; they come back here
 * with `review=pending|rejected`, shown above the form.
 */
export default async function SignInPage({
  params,
  searchParams,
}: PageProps<'/[locale]/sign-in/[[...sign-in]]'>) {
  const locale = await resolveLocale(params);
  const query = await searchParams;
  const review = reviewStateOf(query.review);
  const t = await getTranslations('webAuth.signIn');
  return (
    <AuthShell title={t('title')} lead={t('lead')}>
      <div className="flex w-full flex-col items-center gap-6">
        {review === null ? null : (
          <ReviewNotice
            state={review}
            accountType={reviewAccountOf(query.account)}
            contactEmail={serverEnv().CONTACT_EMAIL}
          />
        )}
        <SignIn
          routing="path"
          path={withLocale(routes.signIn, locale)}
          signUpUrl={withLocale(routes.signUp, locale)}
          forceRedirectUrl={accessCheckPath(locale, safeReturnTo(query.redirect_url, locale))}
          // Registration is shut while the site is closed: its link would only lead to the welcome page.
          {...(siteClosed()
            ? { appearance: { elements: { footerAction: { display: 'none' } } } }
            : {})}
        />
      </div>
    </AuthShell>
  );
}
