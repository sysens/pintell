import { Show } from '@clerk/nextjs';
import type { AccountType } from '@pintell/contracts';
import type { Locale } from '@pintell/i18n';
import { BrandLogo, Button } from '@pintell/ui';
import { getTranslations } from 'next-intl/server';

import { Link } from '@/i18n/navigation';
import { workspaceLabel, workspacePagesFor } from '@/lib/auth/workspace';
import { routes } from '@/lib/routes';

import { AuthArea } from './auth-area';
import { Container } from './container';
import { HeaderShell } from './header-shell';
import { LocaleSwitcher } from './locale-switcher';
import { MainNav, type NavItem } from './main-nav';
import { MobileNav, type MobileNavProps } from './mobile-nav';
import { ThemeSwitcher } from './theme-switcher';

/**
 * Sticky white header: logo, main navigation, language, theme and account controls.
 * Visitors see Pricing; members see Chat in its place (legacy `Layout`) and
 * reach their own pages from the account menu, so the row keeps six labels.
 */
export async function SiteHeader({ locale }: { locale: Locale }) {
  const t = await getTranslations('webLayout');
  const common = await getTranslations('common');
  const themeLabels = {
    toggle: common('theme.label'),
    light: common('theme.light'),
    dark: common('theme.dark'),
    system: common('theme.system'),
  };
  const shared: NavItem[] = [
    { href: routes.tenders, label: t('nav.tenders') },
    { href: routes.awards, label: t('nav.awards') },
    { href: routes.companies, label: t('nav.companies') },
    { href: routes.experts, label: t('nav.experts') },
    { href: routes.search, label: t('nav.searchAi') },
  ];
  const visitorItems = [...shared, { href: routes.pricing, label: t('nav.pricing') }];
  const memberItems = [...shared, { href: routes.chat, label: t('nav.chat') }];
  const itemsFor = (type: AccountType): NavItem[] =>
    workspacePagesFor(type).map((page) => ({
      href: page.href,
      label: t(`member.${workspaceLabel(page.key, type)}`),
    }));
  const workspace = {
    title: t('member.title'),
    items: { company: itemsFor('company'), expert: itemsFor('expert') },
  };
  const mobile: Omit<MobileNavProps, 'items' | 'workspace' | 'actions'> = {
    labels: {
      open: common('a11y.openMenu'),
      close: common('a11y.closeMenu'),
      title: t('header.mobileNav'),
      description: t('meta.tagline'),
    },
    footer: (
      <div className="flex items-center gap-2">
        <LocaleSwitcher label={common('language.switcher')} className="h-11 flex-1" />
        <ThemeSwitcher labels={themeLabels} className="size-11" />
      </div>
    ),
  };
  const visitorActions = (
    <>
      <Button asChild size="lg" shape="pill" className="w-full">
        <Link href={routes.signUp}>{t('auth.register')}</Link>
      </Button>
      <Button asChild size="lg" shape="pill" variant="outline" className="w-full">
        <Link href={routes.signIn}>{t('auth.signIn')}</Link>
      </Button>
    </>
  );
  const navLabel = t('header.mainNav');
  return (
    <HeaderShell>
      <Container className="flex h-16 items-center gap-3 lg:gap-6">
        <Link
          href={routes.home}
          aria-label={t('header.homeLink')}
          className="focus-visible:ring-ring shrink-0 rounded-md outline-none focus-visible:ring-2"
        >
          <BrandLogo className="font-wide text-base tracking-[0.02em] uppercase" />
        </Link>
        {/* Six labels plus the account controls need ~1150px; below xl the menu sheet takes over. */}
        <Show when="signed-out" treatPendingAsSignedOut={false}>
          <MainNav items={visitorItems} label={navLabel} className="hidden xl:block" />
        </Show>
        <Show when="signed-in" treatPendingAsSignedOut={false}>
          <MainNav items={memberItems} label={navLabel} className="hidden xl:block" />
        </Show>
        <div className="ml-auto flex items-center gap-1 sm:gap-1.5">
          <LocaleSwitcher
            label={common('language.switcher')}
            compact
            className="hover:bg-accent hidden h-9 border-transparent bg-transparent shadow-none sm:flex"
          />
          <ThemeSwitcher labels={themeLabels} className="hidden sm:inline-flex" />
          <AuthArea locale={locale} />
          <Show when="signed-out" treatPendingAsSignedOut={false}>
            <MobileNav items={visitorItems} actions={visitorActions} {...mobile} />
          </Show>
          <Show when="signed-in" treatPendingAsSignedOut={false}>
            <MobileNav items={memberItems} workspace={workspace} {...mobile} />
          </Show>
        </div>
      </Container>
    </HeaderShell>
  );
}
