import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { ConsentControls } from '@/components/legal/consent-controls';
import { LegalDocument } from '@/components/legal/legal-document';
import { serverEnv } from '@/env/server';
import { resolveLocale } from '@/i18n/params';
import { routes } from '@/lib/routes';
import { pageMetadata } from '@/lib/seo/metadata';

export async function generateMetadata({
  params,
}: PageProps<'/[locale]/legal/privacy'>): Promise<Metadata> {
  const locale = await resolveLocale(params);
  const t = await getTranslations({ locale, namespace: 'webLegal.privacy' });
  return pageMetadata({
    locale,
    path: routes.privacy,
    title: t('metaTitle'),
    description: t('metaDescription'),
  });
}

const SECTIONS = [
  'collected',
  'public',
  'vendor',
  'processors',
  'cookies',
  'retention',
  'rights',
] as const;

export default async function PrivacyPage({ params }: PageProps<'/[locale]/legal/privacy'>) {
  const locale = await resolveLocale(params);
  const t = await getTranslations('webLegal.privacy');
  const contactEmail = serverEnv().CONTACT_EMAIL;
  const sections = SECTIONS.map((id) => ({
    id,
    title: t(`${id}Title`),
    body: <p>{t(`${id}Body`)}</p>,
  }));
  return (
    <LegalDocument
      locale={locale}
      title={t('title')}
      intro={t('intro')}
      sections={[
        ...sections,
        {
          id: 'statistics',
          title: t('preferenceTitle'),
          body: (
            <ConsentControls
              labels={{
                granted: t('preferenceGranted'),
                denied: t('preferenceDenied'),
                unset: t('preferenceUnset'),
                unavailable: t('preferenceUnavailable'),
                doNotTrack: t('preferenceDnt'),
                allow: t('allow'),
                deny: t('deny'),
              }}
            />
          ),
        },
      ]}
      footer={
        contactEmail === undefined ? null : (
          <p className="text-muted-foreground border-t pt-4 text-sm">
            <a
              href={`mailto:${contactEmail}`}
              className="text-foreground decoration-border-strong hover:decoration-foreground font-medium underline underline-offset-4"
            >
              {t('contactBody', { email: contactEmail })}
            </a>
          </p>
        )
      }
    />
  );
}
