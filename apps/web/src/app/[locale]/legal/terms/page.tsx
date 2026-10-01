import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { LegalDocument } from '@/components/legal/legal-document';
import { serverEnv } from '@/env/server';
import { resolveLocale } from '@/i18n/params';
import { routes } from '@/lib/routes';
import { pageMetadata } from '@/lib/seo/metadata';

export async function generateMetadata({
  params,
}: PageProps<'/[locale]/legal/terms'>): Promise<Metadata> {
  const locale = await resolveLocale(params);
  const t = await getTranslations({ locale, namespace: 'webLegal.terms' });
  return pageMetadata({
    locale,
    path: routes.terms,
    title: t('metaTitle'),
    description: t('metaDescription'),
  });
}

const SECTIONS = [
  'service',
  'accounts',
  'accuracy',
  'use',
  'content',
  'liability',
  'changes',
] as const;

export default async function TermsPage({ params }: PageProps<'/[locale]/legal/terms'>) {
  const locale = await resolveLocale(params);
  const t = await getTranslations('webLegal');
  const contactEmail = serverEnv().CONTACT_EMAIL;
  return (
    <LegalDocument
      locale={locale}
      title={t('terms.title')}
      intro={t('terms.intro')}
      sections={SECTIONS.map((id) => ({
        id,
        title: t(`terms.${id}Title`),
        body: <p>{t(`terms.${id}Body`)}</p>,
      }))}
      footer={
        contactEmail === undefined ? null : (
          <p className="text-muted-foreground border-t pt-4 text-sm">
            {t('shared.contact')}:{' '}
            <a
              href={`mailto:${contactEmail}`}
              className="text-foreground decoration-border-strong hover:decoration-foreground font-medium underline underline-offset-4"
            >
              {contactEmail}
            </a>
          </p>
        )
      }
    />
  );
}
