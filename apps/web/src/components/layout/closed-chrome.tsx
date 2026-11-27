import { BrandLogo } from '@pintell/ui';
import { getTranslations } from 'next-intl/server';

import { Link } from '@/i18n/navigation';
import { routes } from '@/lib/routes';

import { Container } from './container';
import { HeaderShell } from './header-shell';
import { LocaleSwitcher } from './locale-switcher';
import { ThemeSwitcher } from './theme-switcher';

/**
 * The header of the closed site (`SITE_CLOSED`, no session): the logo, the
 * language and the theme. No navigation and no account controls: every page
 * they would lead to is closed, and sign-in is reached by its address only.
 */
export async function ClosedHeader() {
  const t = await getTranslations('webLayout');
  const common = await getTranslations('common');
  return (
    <HeaderShell>
      <Container className="flex h-16 items-center gap-3">
        <Link
          href={routes.home}
          aria-label={t('header.homeLink')}
          className="focus-visible:ring-ring shrink-0 rounded-md outline-none focus-visible:ring-2"
        >
          <BrandLogo />
        </Link>
        <div className="ml-auto flex items-center gap-1 sm:gap-1.5">
          <LocaleSwitcher
            label={common('language.switcher')}
            compact
            className="hover:bg-accent h-9 border-transparent bg-transparent shadow-none"
          />
          <ThemeSwitcher
            labels={{
              toggle: common('theme.label'),
              light: common('theme.light'),
              dark: common('theme.dark'),
              system: common('theme.system'),
            }}
          />
        </div>
      </Container>
    </HeaderShell>
  );
}

/** The footer of the closed site: the copyright line and the privacy notice, the one page still open. */
export async function ClosedFooter() {
  const t = await getTranslations('webLayout.footer');
  return (
    <footer className="bg-subtle text-muted-foreground mt-auto border-t print:hidden">
      <Container className="flex flex-col gap-2 py-5 text-xs sm:flex-row sm:items-center sm:justify-between">
        <p>{t('copyright', { year: new Date().getUTCFullYear() })}</p>
        <Link
          href={routes.privacy}
          className="hover:text-foreground focus-visible:ring-ring w-fit rounded-sm underline-offset-4 outline-none hover:underline focus-visible:ring-2"
        >
          {t('privacy')}
        </Link>
      </Container>
    </footer>
  );
}
