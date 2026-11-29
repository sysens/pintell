import { ClerkLoading, OrganizationSwitcher, Show } from '@clerk/nextjs';
import type { AccountType } from '@pintell/contracts';
import { getMessages, pickMessages, type Locale } from '@pintell/i18n';
import { Button, Skeleton } from '@pintell/ui';
import { NextIntlClientProvider } from 'next-intl';
import { getTranslations } from 'next-intl/server';

import { NotificationBell } from '@/components/alerts/notification-bell';

import { Link } from '@/i18n/navigation';
import { withLocale } from '@/i18n/locale-path';
import { workspaceLabel, workspacePagesFor } from '@/lib/auth/workspace';
import { routes } from '@/lib/routes';

import { AccountMenu, type WorkspaceLinks } from './account-menu';

/**
 * Right end of the header. Signed out: "Sign in" and the blue "Register".
 * Signed in: the notification bell, the organization switcher and the account
 * menu, which also leads to the member's workspace pages. The slot has a
 * fixed size and skeletons while Clerk loads, so nothing in the header moves.
 */
export async function AuthArea({ locale }: { locale: Locale }) {
  const t = await getTranslations('webLayout.auth');
  const member = await getTranslations('webLayout.member');
  const onboarding = withLocale(routes.onboarding, locale);
  const linksFor = (type: AccountType) =>
    workspacePagesFor(type).map((page) => ({
      key: page.key,
      href: withLocale(page.href, locale),
      label: member(workspaceLabel(page.key, type)),
    }));
  const workspace: WorkspaceLinks = { company: linksFor('company'), expert: linksFor('expert') };
  return (
    <div className="flex h-11 items-center justify-end gap-1.5 sm:h-9 sm:min-w-44">
      <Show when="signed-out" treatPendingAsSignedOut={false}>
        <Button asChild variant="ghost" shape="pill" className="hidden sm:inline-flex">
          <Link href={routes.signIn}>{t('signIn')}</Link>
        </Button>
        <Button asChild shape="pill" className="h-11 px-5 sm:h-9">
          <Link href={routes.signUp}>{t('register')}</Link>
        </Button>
      </Show>
      <Show when="signed-in" treatPendingAsSignedOut={false}>
        <ClerkLoading>
          <Skeleton className="hidden h-8 w-36 md:block" />
          <Skeleton className="size-8 rounded-full" />
        </ClerkLoading>
        <NextIntlClientProvider messages={pickMessages(getMessages(locale), ['webAlerts'])}>
          <NotificationBell />
        </NextIntlClientProvider>
        {/* Narrower where the full navigation shares the row (xl), so it never overflows. */}
        <div className="hidden max-w-48 md:block xl:max-w-36 2xl:max-w-48">
          <OrganizationSwitcher
            hidePersonal
            createOrganizationUrl={onboarding}
            // Members are managed on the organization page (companies only; an
            // expert is sent to the dashboard), never in Clerk's modal.
            organizationProfileMode="navigation"
            organizationProfileUrl={withLocale(routes.organization, locale)}
            afterCreateOrganizationUrl={onboarding}
            afterSelectOrganizationUrl={withLocale(routes.tenders, locale)}
          />
        </div>
        <AccountMenu links={workspace} />
      </Show>
    </div>
  );
}
