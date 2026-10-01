import { SignIn } from '@clerk/nextjs';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { AuthFrame } from '@/components/shell/auth-frame';
import { SIGN_IN_PATH } from '@/lib/access/paths';
import { loadOpenTenderCount } from '@/lib/api/live-figure';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('common.action');
  return { title: t('signIn') };
}

/**
 * Clerk sign-in (same instance as the public site); console access is checked after it.
 * Sign-in only: operators register on the public site, so an unknown e-mail here is
 * told the account does not exist instead of being offered a sign-up.
 */
export default async function SignInPage() {
  const [t, openTenders] = await Promise.all([
    getTranslations('consoleLayout.signIn'),
    loadOpenTenderCount(),
  ]);
  const figure =
    openTenders === null ? null : (
      <p className="flex items-center gap-2.5 rounded-lg border border-current/15 bg-current/5 px-4 py-3 text-sm font-medium tabular-nums">
        <span aria-hidden="true" className="bg-success size-2 shrink-0 rounded-full" />
        {t('liveFigure', { count: openTenders })}
      </p>
    );
  return (
    <AuthFrame figure={figure}>
      <div className="flex w-full max-w-[25rem] flex-col gap-6">
        <div className="flex flex-col gap-2">
          <h1 className="text-heading text-2xl leading-tight font-semibold tracking-[-0.025em]">
            {t('title')}
          </h1>
          <p className="text-muted-foreground text-sm">{t('body')}</p>
        </div>
        <SignIn
          routing="path"
          path={SIGN_IN_PATH}
          fallbackRedirectUrl="/"
          withSignUp={false}
          appearance={{ elements: { rootBox: 'w-full', cardBox: 'w-full max-w-none' } }}
        />
      </div>
    </AuthFrame>
  );
}
