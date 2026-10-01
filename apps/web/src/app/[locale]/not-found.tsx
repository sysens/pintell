import { isLocale } from '@pintell/i18n';
import { Button, IconTile, SearchBar } from '@pintell/ui';
import { SearchXIcon } from 'lucide-react';
import { getLocale, getTranslations } from 'next-intl/server';

import { Container } from '@/components/layout/container';
import { withLocale } from '@/i18n/locale-path';
import { Link } from '@/i18n/navigation';
import { routing } from '@/i18n/routing';
import { routes } from '@/lib/routes';

/** A wrong address: say so, offer the tender search and the two likely next pages. */
export default async function NotFound() {
  const t = await getTranslations('webLayout.notFound');
  const hero = await getTranslations('webHome.hero');
  const current = await getLocale();
  const locale = isLocale(current) ? current : routing.defaultLocale;
  return (
    <div className="bg-background relative isolate flex flex-1 overflow-hidden">
      <div aria-hidden="true" className="bg-dot-grid absolute inset-0 -z-10" />
      <Container className="flex max-w-3xl flex-col items-start gap-6 py-16 lg:py-24">
        <IconTile variant="frame" size="xl" aria-hidden="true" className="text-muted-foreground">
          <SearchXIcon />
        </IconTile>
        <div className="flex flex-col gap-3">
          <p className="text-muted-foreground text-xs font-semibold tracking-[0.06em] uppercase">
            {t('eyebrow')}
          </p>
          <h1 className="text-[2rem] leading-tight tracking-[-0.02em] sm:text-[2.5rem]">
            {t('title')}
          </h1>
          <p className="text-muted-foreground max-w-xl text-base leading-relaxed">{t('body')}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild size="lg">
            <Link href={routes.tenders}>{t('tenders')}</Link>
          </Button>
          <Button asChild size="lg" variant="outline">
            <Link href={routes.home}>{t('home')}</Link>
          </Button>
        </div>
        <div className="flex w-full flex-col gap-3 border-t pt-6">
          <h2 className="text-base">{t('searchTitle')}</h2>
          <SearchBar
            action={withLocale(routes.tenders, locale)}
            label={hero('searchLabel')}
            placeholder={hero('searchPlaceholder')}
            submitLabel={hero('searchSubmit')}
          />
        </div>
      </Container>
    </div>
  );
}
