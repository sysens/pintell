import { getMessages, DEFAULT_LOCALE } from '@pintell/i18n';
import { BRAND_NAME } from '@pintell/ui';
import type { MetadataRoute } from 'next';

/** Installable-app metadata; the icons are drawn from the brand mark by `icon.tsx`. */
export default function manifest(): MetadataRoute.Manifest {
  const meta = getMessages(DEFAULT_LOCALE).webLayout.meta;
  return {
    name: `${BRAND_NAME} — ${meta.tagline}`,
    short_name: BRAND_NAME,
    description: meta.description,
    start_url: `/${DEFAULT_LOCALE}`,
    display: 'standalone',
    background_color: '#ffffff',
    theme_color: '#184263',
    lang: DEFAULT_LOCALE,
    icons: [
      { src: '/icon', sizes: '512x512', type: 'image/png' },
      { src: '/apple-icon', sizes: '180x180', type: 'image/png' },
    ],
  };
}
