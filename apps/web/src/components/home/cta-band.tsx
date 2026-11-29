import { Show } from '@clerk/nextjs';
import { Button } from '@pintell/ui';
import { getTranslations } from 'next-intl/server';

import { Container } from '@/components/layout/container';
import { Link } from '@/i18n/navigation';
import { routes } from '@/lib/routes';

/**
 * The close of every page, above the footer: the glow turns the page from its
 * background to black, then, for visitors without a session, a large centred
 * call to add their company, or to compare plans first. Members get the glow
 * alone. The black band runs straight into the black footer.
 */
export async function CtaBand() {
  const t = await getTranslations('webHome.cta');
  return (
    <>
      <div aria-hidden="true" className="glow-dusk relative -mb-px h-40 sm:h-64" />
      <Show when="signed-out" treatPendingAsSignedOut={false}>
        <section aria-labelledby="cta-heading" className="dark text-foreground bg-black">
          <Container className="flex flex-col items-center gap-6 pt-4 pb-24 text-center lg:pb-32">
            <h2
              id="cta-heading"
              className="text-display text-heading max-w-5xl text-[1.625rem] sm:text-[3.25rem] lg:text-[4.5rem]"
            >
              {t('title')}
            </h2>
            <p className="text-muted-foreground max-w-xl text-base leading-relaxed sm:text-lg">
              {t('body')}
            </p>
            <div className="mt-2 flex flex-col gap-3 sm:flex-row">
              <Button asChild size="lg" shape="pill" variant="inverse" className="px-7">
                <Link href={routes.signUp}>{t('register')}</Link>
              </Button>
              <Button
                asChild
                size="lg"
                shape="pill"
                variant="ghost"
                className="border-foreground/30 hover:border-foreground border px-7 hover:bg-transparent"
              >
                <Link href={routes.pricing}>{t('pricing')}</Link>
              </Button>
            </div>
          </Container>
        </section>
      </Show>
    </>
  );
}
