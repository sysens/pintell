import { SignUp } from '@clerk/nextjs';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { AuthShell } from '@/components/auth/auth-shell';
import { withLocale } from '@/i18n/locale-path';
import { resolveLocale } from '@/i18n/params';
import { routes } from '@/lib/routes';
import { pageMetadata } from '@/lib/seo/metadata';

export async function generateMetadata({
  params,
}: PageProps<'/[locale]/sign-up/[[...sign-up]]'>): Promise<Metadata> {
  const locale = await resolveLocale(params);
  const t = await getTranslations({ locale, namespace: 'webAuth.signUp' });
  return pageMetadata({
    locale,
    path: routes.signUp,
    title: t('metaTitle'),
    description: t('lead'),
    noIndex: true,
  });
}

/** Clerk's registration flow; a new account continues to organization onboarding. */
export default async function SignUpPage({
  params,
}: PageProps<'/[locale]/sign-up/[[...sign-up]]'>) {
  const locale = await resolveLocale(params);
  const t = await getTranslations('webAuth.signUp');
  return (
    <AuthShell title={t('title')} lead={t('lead')}>
      <SignUp
        routing="path"
        path={withLocale(routes.signUp, locale)}
        signInUrl={withLocale(routes.signIn, locale)}
        fallbackRedirectUrl={withLocale(routes.onboarding, locale)}
      />
    </AuthShell>
  );
}
