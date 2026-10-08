import { BrandLogo } from '@pintell/ui';
import { getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';

import { Link } from '@/i18n/navigation';
import { WORKSPACE_PAGES } from '@/lib/auth/workspace';
import { routes } from '@/lib/routes';
import { EMPTY_TENDER_QUERY } from '@/lib/tenders/filters';
import { listModeHref } from '@/lib/tenders/list-modes';

import { Container } from './container';
import { LocaleSwitcher } from './locale-switcher';
import { ThemeSwitcher } from './theme-switcher';

const linkClass =
  'text-muted-foreground hover:text-foreground focus-visible:ring-ring inline-flex min-h-11 items-center rounded-sm underline-offset-4 outline-none transition-colors duration-150 hover:underline focus-visible:ring-2 sm:min-h-0';

function FooterColumn({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-3">
      <h2 className="text-heading text-sm font-semibold">{title}</h2>
      <ul className="flex flex-col gap-0 text-sm sm:gap-2.5">{children}</ul>
    </div>
  );
}

/**
 * Quiet footer on the subtle surface: brand, product, member workspace,
 * company and legal columns; language and theme. Where the data comes from is
 * the landing page's to say (and the data-sources page's, with the licences).
 * Workspace links send visitors to sign in first, like every other member page.
 */
export async function SiteFooter({ contactEmail }: { contactEmail: string | undefined }) {
  const t = await getTranslations('webLayout');
  const common = await getTranslations('common');
  const year = new Date().getUTCFullYear();
  const product = [
    { href: routes.tenders, label: t('nav.tenders') },
    { href: listModeHref(EMPTY_TENDER_QUERY, 'forecasting'), label: t('footer.forecasting') },
    { href: listModeHref(EMPTY_TENDER_QUERY, 'job_board'), label: t('footer.jobBoard') },
    { href: routes.awards, label: t('nav.awards') },
    { href: routes.companies, label: t('nav.companies') },
    { href: routes.experts, label: t('nav.experts') },
    { href: routes.search, label: t('nav.searchAi') },
    { href: routes.pricing, label: t('footer.pricing') },
  ];
  const legal = [
    { href: routes.terms, label: t('footer.terms') },
    { href: routes.privacy, label: t('footer.privacy') },
    { href: routes.dataSources, label: t('footer.dataSources') },
  ];
  return (
    <footer className="bg-subtle text-muted-foreground mt-auto border-t print:hidden">
      <Container className="grid grid-cols-2 gap-x-6 gap-y-10 py-14 lg:grid-cols-[1.5fr_1fr_1fr_1fr_1fr] lg:gap-8 lg:py-16">
        <div className="col-span-2 flex flex-col gap-4 lg:col-span-1">
          <BrandLogo />
          <p className="max-w-xs text-sm leading-relaxed">{t('meta.tagline')}</p>
        </div>
        <FooterColumn title={t('footer.product')}>
          {product.map((item) => (
            <li key={item.href}>
              <Link href={item.href} className={linkClass}>
                {item.label}
              </Link>
            </li>
          ))}
        </FooterColumn>
        <FooterColumn title={t('member.title')}>
          <li>
            <Link href={routes.chat} className={linkClass}>
              {t('member.chat')}
            </Link>
          </li>
          {WORKSPACE_PAGES.map((page) => (
            <li key={page.key}>
              <Link href={page.href} className={linkClass}>
                {t(`member.${page.key}`)}
              </Link>
            </li>
          ))}
        </FooterColumn>
        <FooterColumn title={t('footer.company')}>
          <li>
            <Link href={routes.about} className={linkClass}>
              {t('footer.about')}
            </Link>
          </li>
          {contactEmail === undefined ? null : (
            <li>
              <a href={`mailto:${contactEmail}`} className={linkClass}>
                {t('footer.contact')}
              </a>
            </li>
          )}
        </FooterColumn>
        <FooterColumn title={t('footer.legal')}>
          {legal.map((item) => (
            <li key={item.href}>
              <Link href={item.href} className={linkClass}>
                {item.label}
              </Link>
            </li>
          ))}
        </FooterColumn>
      </Container>
      <div className="border-t">
        <Container className="flex flex-col gap-4 py-5 text-xs sm:flex-row sm:items-center sm:justify-between">
          <p>{t('footer.copyright', { year })}</p>
          <div
            role="group"
            aria-label={t('footer.preferences')}
            className="flex items-center gap-2"
          >
            <LocaleSwitcher
              label={common('language.switcher')}
              className="bg-background h-11 min-w-36 sm:h-9"
            />
            <ThemeSwitcher
              labels={{
                toggle: common('theme.label'),
                light: common('theme.light'),
                dark: common('theme.dark'),
                system: common('theme.system'),
              }}
              className="bg-background size-11 border sm:size-9"
            />
          </div>
        </Container>
      </div>
    </footer>
  );
}
