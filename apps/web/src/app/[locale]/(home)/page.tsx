import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { Capabilities } from '@/components/home/capabilities';
import { ClosedWelcome } from '@/components/home/closed-welcome';
import { CtaBand } from '@/components/home/cta-band';
import { FocusCountries } from '@/components/home/focus-countries';
import { Hero } from '@/components/home/hero';
import { HowItWorks } from '@/components/home/how-it-works';
import { LatestOpportunities } from '@/components/home/latest-opportunities';
import { SourcesBand } from '@/components/home/sources-band';
import { resolveLocale } from '@/i18n/params';
import { createServerApi } from '@/lib/api/server';
import { closedToViewer } from '@/lib/auth/closed-site';
import { settle } from '@/lib/observability';
import { routes } from '@/lib/routes';
import { pageMetadata } from '@/lib/seo/metadata';

const LATEST_COUNT = 5;

export async function generateMetadata({ params }: PageProps<'/[locale]'>): Promise<Metadata> {
  const locale = await resolveLocale(params);
  if (await closedToViewer()) {
    const gate = await getTranslations({ locale, namespace: 'webHome.gate' });
    return pageMetadata({
      locale,
      path: routes.home,
      title: gate('metaTitle'),
      description: gate('intro'),
    });
  }
  const t = await getTranslations({ locale, namespace: 'webHome.meta' });
  return pageMetadata({
    locale,
    path: routes.home,
    title: t('title'),
    description: t('description'),
  });
}

export default async function HomePage({ params }: PageProps<'/[locale]'>) {
  const locale = await resolveLocale(params);
  // A closed site (SITE_CLOSED) shows a visitor without a session the welcome page instead.
  if (await closedToViewer()) {
    return <ClosedWelcome locale={locale} />;
  }
  const api = await createServerApi({ tags: ['home'] });
  const [stats, jobs, tenders, facets] = await Promise.all([
    settle('home.stats', api.tenders.stats()),
    // Open calls for individual consultants.
    settle(
      'home.latestJobs',
      api.tenders.list({ view: 'job_board', sort: 'published', pageSize: LATEST_COUNT }),
    ),
    // Open opportunities an organisation can bid for.
    settle(
      'home.latestTenders',
      api.tenders.list({
        stage: ['open'],
        eligibility: 'organisation',
        sort: 'published',
        pageSize: LATEST_COUNT,
      }),
    ),
    settle('home.facets', api.tenders.facets({ stage: ['open'] })),
  ]);
  const today = new Date().toISOString().slice(0, 10);
  return (
    <>
      <Hero locale={locale} stats={stats} facets={facets} />
      <SourcesBand stats={stats} locale={locale} />
      <HowItWorks />
      <Capabilities />
      <LatestOpportunities
        jobs={jobs?.items ?? null}
        tenders={tenders?.items ?? null}
        today={today}
      />
      <FocusCountries facets={facets} locale={locale} />
      <CtaBand />
    </>
  );
}
