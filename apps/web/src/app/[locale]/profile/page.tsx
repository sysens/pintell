import { accountTypeOf } from '@pintell/contracts';
import { PageHeader } from '@pintell/ui';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { SearchUploadCard } from '@/components/experts/search/search-upload-card';
import { Container } from '@/components/layout/container';
import { ClientMessages } from '@/components/member/client-messages';
import { ProfileEditor } from '@/components/profile/profile-editor';
import { Link } from '@/i18n/navigation';
import { resolveLocale } from '@/i18n/params';
import { getViewerAccess, requireMember } from '@/lib/auth/require-member';
import { countryOptions } from '@/lib/i18n/countries';
import { routes } from '@/lib/routes';
import { pageMetadata } from '@/lib/seo/metadata';

type Props = PageProps<'/[locale]/profile'>;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const locale = await resolveLocale(params);
  const t = await getTranslations({ locale, namespace: 'webProfile' });
  // The same cached `me` read the page makes: the title names the account's own profile.
  const access = await getViewerAccess(locale);
  const expert =
    access.kind === 'member' && accountTypeOf(access.me.organization?.kind ?? null) === 'expert';
  return pageMetadata({
    locale,
    path: routes.profile,
    title: expert ? t('expert.meta.title') : t('meta.title'),
    description: expert ? t('expert.meta.description') : t('meta.description'),
    noIndex: true,
  });
}

/**
 * Legacy L-61 and M3: the profile every compliance verdict is computed from.
 * A company edits its "Company profile" in the M3 sections (legal details,
 * registrations, financials, projects, staff, certificates, integrity,
 * languages); an expert their "Expert profile" (degree, experience,
 * languages, education, assignments, certifications). Both keep the evidence
 * documents that turn a claimed fact into a verified one.
 */
export default async function ProfilePage({ params }: Props) {
  const locale = await resolveLocale(params);
  const { me, api } = await requireMember(routes.profile, locale);
  const accountType = accountTypeOf(me.organization?.kind ?? null);
  const [profile, evidence] = await Promise.all([
    api.organization.profile(),
    api.organization.evidence.list(),
  ]);
  const t = await getTranslations({ locale, namespace: 'webProfile' });
  const search = await getTranslations({ locale, namespace: 'webExperts.search' });
  const expert = accountType === 'expert';
  return (
    <ClientMessages locale={locale} namespaces={['webProfile', 'webExperts', 'enums']}>
      <div className="bg-canvas flex-1">
        <Container className="flex flex-col gap-5 py-6">
          <PageHeader
            title={expert ? t('expert.meta.title') : t('meta.title')}
            description={expert ? t('expert.meta.lead') : t('meta.lead')}
            className="pb-0"
          />
          {expert ? null : (
            // A firm staffs a proposal from the directory; an expert is one of its people.
            <SearchUploadCard
              title={search('profileTitle')}
              lead={search('profileLead')}
              footer={
                <Link
                  href={routes.expertSearches}
                  className="text-foreground font-semibold underline-offset-2 hover:underline"
                >
                  {search('profileAll')}
                </Link>
              }
            />
          )}
          <ProfileEditor
            profile={profile}
            evidence={evidence.items}
            accountType={accountType}
            canEdit={me.organization?.role === 'admin'}
            countries={countryOptions(locale)}
            currentYear={new Date().getUTCFullYear()}
          />
        </Container>
      </div>
    </ClientMessages>
  );
}
