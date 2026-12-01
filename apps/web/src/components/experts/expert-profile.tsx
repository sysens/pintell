import type { Expert, ExpertLookupResponse } from '@pintell/contracts';
import type { Locale } from '@pintell/i18n';
import { Badge, Button } from '@pintell/ui';
import { AwardIcon, BriefcaseIcon, ExternalLinkIcon, LanguagesIcon, ListIcon } from 'lucide-react';
import { getTranslations } from 'next-intl/server';

import { Container } from '@/components/layout/container';
import { DetailSection } from '@/components/market/detail-section';
import { RecordHeader } from '@/components/market/record-header';
import { inLocale } from '@/lib/compliance/localized';
import { formatNumber } from '@/lib/format/numbers';
import { routes } from '@/lib/routes';

import { ExpertAvatar } from './expert-avatar';
import { ExpertLookupPanel } from './expert-lookup';
import {
  CredentialsSection,
  EducationSection,
  ExperienceSection,
  SkillsSection,
} from './expert-sections';

/**
 * One person from the directory, as the profile page shows them: on the black
 * stage their portrait, name in wide capitals, roles and the four counts in
 * ticked cells; below the glow, about, skills, experience, education and
 * credentials, with what a lookup found and the contacts beside them. The
 * page loads the data and checks access; this only draws it.
 */
export async function ExpertProfile({
  expert,
  lookup,
  locale,
}: {
  expert: Expert;
  /** What a lookup found about the present work and contacts; null when it could not be read. */
  lookup: ExpertLookupResponse | null;
  locale: Locale;
}) {
  const t = await getTranslations({ locale, namespace: 'webExperts.profile' });
  const common = await getTranslations({ locale, namespace: 'common.a11y' });
  const directory = await getTranslations({ locale, namespace: 'webExperts.directory' });
  const count = (value: number): string => formatNumber(value, locale);
  return (
    <>
      <RecordHeader
        tone="stage"
        title={expert.fullName}
        eyebrow={t('eyebrow')}
        media={<ExpertAvatar name={expert.fullName} photoUrl={expert.photoUrl} size="xl" />}
        crumbs={[{ href: routes.experts, label: directory('title') }, { label: expert.fullName }]}
        description={expert.briefInfo ?? undefined}
        meta={
          expert.roles.length === 0 ? undefined : (
            <>
              {expert.roles.map((role) => (
                <Badge
                  key={role.slug}
                  variant="outline"
                  size="lg"
                  radius="full"
                  className="label-mono text-foreground border-foreground/30"
                >
                  {`${inLocale(role.familyName, locale)} / ${inLocale(role.name, locale)}`}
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
      <div className="bg-background flex-1">
        <Container className="flex flex-col gap-5 pb-12 sm:pb-16">
          <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-[minmax(0,1fr)_22rem]">
            <div className="flex min-w-0 flex-col gap-8">
              {expert.about === null ? null : (
                <DetailSection title={t('about')}>
                  <p className="text-[0.9375rem] leading-relaxed whitespace-pre-line">
                    {expert.about}
                  </p>
                </DetailSection>
              )}
              <SkillsSection expert={expert} />
              <ExperienceSection experiences={expert.experiences} />
              <EducationSection educations={expert.educations} />
              <CredentialsSection expert={expert} />
            </div>
            <aside className="flex flex-col gap-8 lg:sticky lg:top-20">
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
    </>
  );
}
