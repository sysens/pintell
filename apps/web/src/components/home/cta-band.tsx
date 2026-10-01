import { Button } from '@pintell/ui';
import { ArrowRightIcon } from 'lucide-react';
import { getTranslations } from 'next-intl/server';

import { Container } from '@/components/layout/container';
import { Link } from '@/i18n/navigation';
import { routes } from '@/lib/routes';

/** The page's one near-black band: register, or compare plans first. */
export async function CtaBand() {
  const t = await getTranslations('webHome.cta');
  return (
    <section aria-labelledby="cta-heading" className="surface-inverse border-y">
      <Container className="flex flex-col gap-8 py-16 md:flex-row md:items-center md:justify-between lg:py-20">
        <div className="flex max-w-2xl flex-col gap-3">
          <h2
            id="cta-heading"
            className="text-[1.75rem] leading-[1.1] tracking-[-0.03em] sm:text-[2.25rem]"
          >
            {t('title')}
          </h2>
          <p className="text-[0.9375rem] leading-relaxed opacity-75">{t('body')}</p>
        </div>
        <div className="flex shrink-0 flex-col gap-3 sm:flex-row">
          <Button asChild size="lg" variant="inverse">
            <Link href={routes.signUp}>
              {t('register')}
              <ArrowRightIcon aria-hidden="true" />
            </Link>
          </Button>
          <Button
            asChild
            size="lg"
            variant="ghost"
            className="border-background/25 hover:bg-background/10 dark:border-border dark:hover:bg-muted border text-current hover:text-current"
          >
            <Link href={routes.pricing}>{t('pricing')}</Link>
          </Button>
        </div>
      </Container>
    </section>
  );
}
