import { DEFAULT_LOCALE, LOCALES, type Locale } from '@pintell/i18n';
import type { MetadataRoute } from 'next';

import { clientEnv } from '@/env/client';
import { siteClosed } from '@/env/site-gate';
import { withLocale } from '@/i18n/locale-path';
import { createServerApi } from '@/lib/api/server';
import { settle } from '@/lib/observability';
import { routes } from '@/lib/routes';
import { EMPTY_TENDER_QUERY } from '@/lib/tenders/filters';
import { listModeHref } from '@/lib/tenders/list-modes';

// Computed per request (the tender part comes from the API, whose reads are
// cached for a minute); never prerendered at build time, when no API runs.
export const dynamic = 'force-dynamic';

const STATIC_PATHS = [
  routes.home,
  routes.tenders,
  listModeHref(EMPTY_TENDER_QUERY, 'forecasting'),
  listModeHref(EMPTY_TENDER_QUERY, 'job_board'),
  routes.awards,
  routes.companies,
  routes.pricing,
  routes.about,
  routes.terms,
  routes.privacy,
  routes.dataSources,
];

/** Open tenders listed: the most recent ones, which are what searchers look for. */
const TENDER_PAGES = 10;
const PAGE_SIZE = 50;

function entry(
  path: string,
  lastModified: string | undefined,
  priority: number,
): MetadataRoute.Sitemap[number] {
  const url = (locale: Locale) => `${clientEnv.NEXT_PUBLIC_SITE_URL}${withLocale(path, locale)}`;
  return {
    url: url(DEFAULT_LOCALE),
    lastModified,
    priority,
    alternates: { languages: Object.fromEntries(LOCALES.map((locale) => [locale, url(locale)])) },
  };
}

/**
 * Static pages and recent open tenders, each with its three language
 * versions. If the API is unreachable the static part is still served (the
 * failure is reported), so crawlers never get an error.
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  if (siteClosed()) {
    // A closed site has one page a crawler can open; tender addresses would only redirect to it.
    return [entry(routes.home, undefined, 1)];
  }
  const api = await createServerApi({ locale: DEFAULT_LOCALE, tags: ['sitemap'] });
  const pages = await Promise.all(
    Array.from({ length: TENDER_PAGES }, (_, index) =>
      settle(
        'sitemap.tenders',
        api.tenders.list({
          stage: ['open'],
          sort: 'published',
          page: index + 1,
          pageSize: PAGE_SIZE,
        }),
      ),
    ),
  );
  const tenders = pages.flatMap((page) => page?.items ?? []);
  return [
    ...STATIC_PATHS.map((path) => entry(path, undefined, path === routes.home ? 1 : 0.6)),
    ...tenders.map((tender) =>
      entry(routes.tender(tender.id, tender.title), tender.publishedOn ?? undefined, 0.8),
    ),
  ];
}
