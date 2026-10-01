import { Accordion, AccordionContent, AccordionItem, AccordionTrigger, Button } from '@pintell/ui';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { MarketingHeader } from '@/components/common/marketing-header';
import { Container } from '@/components/layout/container';
import { serverEnv } from '@/env/server';
import { Link } from '@/i18n/navigation';
import { resolveLocale } from '@/i18n/params';
import { routes } from '@/lib/routes';
import { pageMetadata } from '@/lib/seo/metadata';

import { CompareTable, type CompareRow } from './compare-table';
import { PlanCard } from './plan-card';

export async function generateMetadata({
  params,
}: PageProps<'/[locale]/pricing'>): Promise<Metadata> {
  const locale = await resolveLocale(params);
  const t = await getTranslations({ locale, namespace: 'webPages.pricing' });
  return pageMetadata({
    locale,
    path: routes.pricing,
    title: t('metaTitle'),
    description: t('metaDescription'),
  });
}

/** Standard and Enterprise, stated plainly: what each includes, how they differ, how to start. */
export default async function PricingPage({ params }: PageProps<'/[locale]/pricing'>) {
  await resolveLocale(params);
  const t = await getTranslations('webPages.pricing');
  const contactEmail = serverEnv().CONTACT_EMAIL;
  const standardFeatures = [
    t('standardMonitoring'),
    t('standardAlerts'),
    t('standardCompliance'),
    t('standardChat'),
    t('standardCompetitors'),
    t('standardContacts'),
  ];
  const enterpriseOnly = [
    t('enterpriseExperts'),
    t('enterpriseSeats'),
    t('enterpriseWhiteLabel'),
    t('enterpriseSupport'),
  ];
  const rows: CompareRow[] = [
    ...standardFeatures.map((label) => ({ label, standard: true, enterprise: true })),
    ...enterpriseOnly.map((label) => ({ label, standard: false, enterprise: true })),
  ];
  const faq = [
    { id: 'free', question: t('faqFreeQuestion'), answer: t('faqFreeAnswer') },
    { id: 'confirmation', question: t('faqConfirmationQuestion'), answer: t('noteConfirmation') },
    { id: 'data', question: t('faqDataQuestion'), answer: t('noteData') },
    { id: 'seats', question: t('faqSeatsQuestion'), answer: t('noteSeats') },
    { id: 'sources', question: t('faqSourcesQuestion'), answer: t('faqSourcesAnswer') },
  ];
  return (
    <div className="bg-canvas flex-1">
      <MarketingHeader eyebrow={t('eyebrow')} title={t('title')} description={t('lead')} />
      <Container className="flex flex-col gap-16 py-12 lg:gap-20 lg:py-16">
        <section aria-labelledby="plans-heading">
          <h2 id="plans-heading" className="sr-only">
            {t('plansHeading')}
          </h2>
          <div className="grid items-start gap-6 md:grid-cols-2 lg:gap-8">
            <PlanCard
              recommended={t('recommended')}
              name={t('standardName')}
              price={t('standardPrice')}
              audience={t('standardAudience')}
              featuresLabel={t('featuresLabel')}
              features={standardFeatures}
              action={
                <Button asChild size="lg" className="w-full">
                  <Link href={routes.signUp}>{t('register')}</Link>
                </Button>
              }
            />
            <PlanCard
              name={t('enterpriseName')}
              price={t('enterprisePrice')}
              audience={t('enterpriseAudience')}
              featuresLabel={t('featuresLabel')}
              features={[t('enterpriseEverything'), ...enterpriseOnly]}
              action={
                <Button asChild size="lg" variant="outline" className="w-full">
                  {contactEmail === undefined ? (
                    <Link href={routes.signUp}>{t('register')}</Link>
                  ) : (
                    <a href={`mailto:${contactEmail}`}>{t('contact')}</a>
                  )}
                </Button>
              }
            />
          </div>
        </section>
        <section aria-labelledby="compare-heading" className="flex flex-col gap-6">
          <div className="flex flex-col gap-2">
            <h2 id="compare-heading" className="text-[1.625rem] tracking-[-0.02em] sm:text-[2rem]">
              {t('compareTitle')}
            </h2>
            <p className="text-muted-foreground text-[0.9375rem]">{t('compareLead')}</p>
          </div>
          <CompareTable
            rows={rows}
            labels={{
              caption: t('compareTitle'),
              feature: t('compareFeature'),
              standard: t('standardName'),
              enterprise: t('enterpriseName'),
              included: t('included'),
              notIncluded: t('notIncluded'),
            }}
          />
        </section>
        <section
          aria-labelledby="faq-heading"
          className="grid gap-6 lg:grid-cols-[minmax(0,4fr)_minmax(0,8fr)] lg:gap-12"
        >
          <h2 id="faq-heading" className="text-[1.625rem] tracking-[-0.02em] sm:text-[2rem]">
            {t('faqTitle')}
          </h2>
          <Accordion type="single" collapsible className="bg-card rounded-xl border px-5 sm:px-6">
            {faq.map((item) => (
              <AccordionItem key={item.id} value={item.id}>
                <AccordionTrigger>{item.question}</AccordionTrigger>
                <AccordionContent className="max-w-prose">{item.answer}</AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        </section>
      </Container>
    </div>
  );
}
