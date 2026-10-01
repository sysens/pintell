import { LOCALES } from '@pintell/i18n';
import type { MetadataRoute } from 'next';

import { clientEnv } from '@/env/client';
import { routes } from '@/lib/routes';

/** Paths that are personal or transactional in every language. */
const PRIVATE_PATHS = [
  routes.signIn,
  routes.signUp,
  routes.onboarding,
  routes.accessCheck,
  routes.search,
  routes.chat,
  routes.profile,
  routes.savedSearches,
  routes.notifications,
  routes.organization,
  routes.recommendations,
];

/** Production is crawled (member and auth pages excepted); every other environment is closed. */
export default function robots(): MetadataRoute.Robots {
  if (clientEnv.NEXT_PUBLIC_APP_ENV !== 'production') {
    return { rules: { userAgent: '*', disallow: '/' } };
  }
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: [
        '/api/',
        ...LOCALES.flatMap((locale) => PRIVATE_PATHS.map((path) => `/${locale}${path}`)),
      ],
    },
    sitemap: `${clientEnv.NEXT_PUBLIC_SITE_URL}/sitemap.xml`,
  };
}
