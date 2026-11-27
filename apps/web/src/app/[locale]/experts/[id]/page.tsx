import { isApiRequestError } from '@pintell/api-client';
import { ensureError, idSchema, type Expert } from '@pintell/contracts';
import { Badge, Button } from '@pintell/ui';
import { AwardIcon, BriefcaseIcon, ExternalLinkIcon, LanguagesIcon, ListIcon } from 'lucide-react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';

import { ExpertAvatar } from '@/components/experts/expert-avatar';
import { ExpertLookupPanel } from '@/components/experts/expert-lookup';
import {
  CredentialsSection,
  EducationSection,
  ExperienceSection,
  SkillsSection,
} from '@/components/experts/expert-sections';
import { Container } from '@/components/layout/container';
import { DetailSection } from '@/components/market/detail-section';
import { RecordHeader } from '@/components/market/record-header';
import { ClientMessages } from '@/components/member/client-messages';
import { resolveLocale } from '@/i18n/params';
import { requireMember } from '@/lib/auth/require-member';
import { inLocale } from '@/lib/compliance/localized';
import { formatNumber } from '@/lib/format/numbers';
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
  const t = await getTranslations({ locale, namespace: 'webExperts.profile' });
  const common = await getTranslations({ locale, namespace: 'common.a11y' });
  const directory = await getTranslations({ locale, namespace: 'webExperts.directory' });
  const count = (value: number): string => formatNumber(value, locale);
  return (
    <ClientMessages locale={locale} namespaces={['webExperts', 'enums']}>
      <RecordHeader
        title={expert.fullName}
        eyebrow={t('eyebrow')}
        media={<ExpertAvatar name={expert.fullName} photoUrl={expert.photoUrl} size="xl" />}
        crumbs={[{ href: routes.experts, label: directory('title') }, { label: expert.fullName }]}
        description={expert.briefInfo ?? undefined}
        meta={
          expert.roles.length === 0 ? undefined : (
            <>
              {expert.roles.map((role) => (
                <Badge key={role.slug} variant="invert-light" size="lg" radius="full">
                  {inLocale(role.familyName, locale)} · {inLocale(role.name, locale)}
                </Badge>
              ))}
            </>
          )
        }
        actions={
          expert.linkedinUrl === null ? undefined : (
            <Button asChild variant="outline" className="max-sm:h-11 max-sm:w-full">
              <a href={expert.linkedinUrl} target="_blank" rel="noopener noreferrer">
                {t('linkedin')}
                <ExternalLinkIcon aria-hidden="true" />
                <span className="sr-only"> {common('newTab')}</span>
              </a>
            </Button>
          )
        }
        factsLabel={t('factsLabel')}
        facts={[
          {
            id: 'years',
            label: t('factYears'),
            icon: <BriefcaseIcon aria-hidden="true" />,
            value: expert.experienceYears === null ? null : count(expert.experienceYears),
          },
          {
            id: 'positions',
            label: t('factPositions'),
            icon: <ListIcon aria-hidden="true" />,
            value: count(expert.experiences.length),
          },
          {
            id: 'languages',
            label: t('languages'),
            icon: <LanguagesIcon aria-hidden="true" />,
            value: count(expert.languages.length),
          },
          {
            id: 'certificates',
            label: t('certificates'),
            icon: <AwardIcon aria-hidden="true" />,
            value: count(expert.certificates.length),
          },
        ]}
      />
      <div className="bg-canvas flex-1">
        <Container className="flex flex-col gap-5 py-6 sm:py-8">
          <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
            <div className="flex min-w-0 flex-col gap-5">
              {expert.about === null ? null : (
                <DetailSection title={t('about')}>
                  <p className="text-sm leading-relaxed whitespace-pre-line">{expert.about}</p>
                </DetailSection>
              )}
              <SkillsSection expert={expert} />
              <ExperienceSection experiences={expert.experiences} />
              <EducationSection educations={expert.educations} />
              <CredentialsSection expert={expert} />
            </div>
            <aside className="flex flex-col gap-5 lg:sticky lg:top-20">
              {lookup === null ? null : <ExpertLookupPanel expertId={expert.id} lookup={lookup} />}
              <DetailSection title={t('contact')}>
                <div className="flex flex-col gap-4 text-sm">
                  {expert.category === null ? null : (
                    <p>{t('category', { category: expert.category.name })}</p>
                  )}
                  {expert.contactInfo === null ? (
                    <p className="text-muted-foreground">{t('noContact')}</p>
                  ) : (
                    <p className="whitespace-pre-line">{expert.contactInfo}</p>
                  )}
                </div>
              </DetailSection>
            </aside>
          </div>
        </Container>
      </div>
    </ClientMessages>
  );
}
