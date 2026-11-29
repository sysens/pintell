import { isApiRequestError } from '@pintell/api-client';
import { ensureError, idSchema, type Expert } from '@pintell/contracts';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';

import { ExpertProfile } from '@/components/experts/expert-profile';
import { ClientMessages } from '@/components/member/client-messages';
import { resolveLocale } from '@/i18n/params';
import { requireMember } from '@/lib/auth/require-member';
import { routes } from '@/lib/routes';
import { pageMetadata } from '@/lib/seo/metadata';

type Props = PageProps<'/[locale]/experts/[id]'>;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const locale = await resolveLocale(params);
  const { id } = await params;
  const t = await getTranslations({ locale, namespace: 'webExperts.profile' });
  return pageMetadata({
    locale,
    path: `${routes.experts}/${encodeURIComponent(id)}`,
    title: t('metaTitle'),
    description: t('metaDescription'),
    noIndex: true,
  });
}

/**
 * One person from the directory: roles, experience, education, languages, certificates,
 * and what a lookup found about their present work and contacts.
 */
export default async function ExpertPage({ params }: Props) {
  const locale = await resolveLocale(params);
  const { id } = await params;
  const { api } = await requireMember(`${routes.experts}/${encodeURIComponent(id)}`, locale);
  if (!idSchema.safeParse(id).success) {
    notFound();
  }
  let expert: Expert;
  try {
    expert = await api.experts.get(id);
  } catch (caught) {
    const failure = ensureError(caught);
    if (isApiRequestError(failure) && failure.code === 'not_found') {
      notFound();
    }
    throw failure;
  }
  // What a lookup found about the present work and contacts: an addition to the
  // profile, so a page whose lookup cannot be read is shown without it.
  const lookup = await api.experts.lookup(id).catch(() => null);
  return (
    <ClientMessages locale={locale} namespaces={['webExperts', 'enums']}>
      <ExpertProfile expert={expert} lookup={lookup} locale={locale} />
    </ClientMessages>
  );
}
