import { Badge, Button } from '@pintell/ui';
import {
  BuildingIcon,
  CircleDotIcon,
  ExternalLinkIcon,
  FileTextIcon,
  LandmarkIcon,
  MapPinIcon,
} from 'lucide-react';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { MembersOnly } from '@/components/common/members-only';
import { Container } from '@/components/layout/container';
import { DetailSection } from '@/components/market/detail-section';
import { RecordAvatar } from '@/components/market/record-avatar';
import { RecordHeader } from '@/components/market/record-header';
import { TeamLeadContact, TeamLeadProjects } from '@/components/market/team-lead-sections';
import { TenderLedgerColumns, TenderLedgerRow } from '@/components/tenders/tender-ledger-row';
import { withLocale } from '@/i18n/locale-path';
import { resolveLocale } from '@/i18n/params';
import { formatNumber } from '@/lib/format/numbers';
import { loadTeamLead } from '@/lib/market/load';
import { routes } from '@/lib/routes';
import { pageMetadata } from '@/lib/seo/metadata';

type Props = PageProps<'/[locale]/team-leads/[slug]'>;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const locale = await resolveLocale(params);
  const { slug } = await params;
  const result = await loadTeamLead(slug);
  const t = await getTranslations({ locale, namespace: 'webCompanies.teamLead' });
  const name = result.ok ? result.data.name : t('breadcrumb');
  return pageMetadata({
    locale,
    path: routes.teamLead(slug),
    title: name,
    description: t('metaDescription', { name }),
    noIndex: !result.ok,
  });
}

export default async function TeamLeadPage({ params }: Props) {
  const locale = await resolveLocale(params);
  const { slug } = await params;
  const result = await loadTeamLead(slug);
  const t = await getTranslations('webCompanies.teamLead');
  const common = await getTranslations('common.a11y');
  if (!result.ok) {
    return (
      <div className="bg-canvas flex-1">
        <Container className="py-8">
          <MembersOnly
            access={result.access}
            returnTo={withLocale(routes.teamLead(slug), locale)}
          />
        </Container>
      </div>
    );
  }
  const lead = result.data;
  const subtitle = [lead.title, lead.unit].filter((part) => part !== null).join(' · ');
  return (
    <>
      <RecordHeader
        tone="stage"
        title={lead.name}
        eyebrow={t('eyebrow')}
        media={<RecordAvatar name={lead.name} photoUrl={lead.photoUrl} shape="person" size="xl" />}
        crumbs={[{ href: routes.teamLeads, label: t('breadcrumb') }, { label: lead.name }]}
        description={subtitle === '' ? undefined : subtitle}
        meta={
          lead.organization === null && lead.countryOffice === null ? undefined : (
            <>
              {lead.organization === null ? null : (
                <Badge variant="outline" size="lg" radius="full" className="text-foreground">
                  <BuildingIcon aria-hidden="true" className="text-muted-foreground" />
                  {lead.organization}
                </Badge>
              )}
              {lead.countryOffice === null ? null : (
                <Badge variant="outline" size="lg" radius="full" className="text-foreground">
                  <MapPinIcon aria-hidden="true" className="text-muted-foreground" />
                  {lead.countryOffice}
                </Badge>
              )}
            </>
          )
        }
        actions={
          lead.bankPageUrl === null ? undefined : (
            <Button asChild variant="outline" className="max-sm:h-11 max-sm:w-full">
              <a href={lead.bankPageUrl} target="_blank" rel="noopener noreferrer">
                {t('bankPage')}
                <ExternalLinkIcon aria-hidden="true" />
                <span className="sr-only"> {common('newTab')}</span>
              </a>
            </Button>
          )
        }
        factsLabel={t('statsLabel')}
        facts={[
          {
            id: 'projects',
            label: t('projects'),
            icon: <LandmarkIcon aria-hidden="true" />,
            value: formatNumber(lead.stats.projects, locale),
          },
          {
            id: 'notices',
            label: t('notices'),
            icon: <FileTextIcon aria-hidden="true" />,
            value: formatNumber(lead.stats.notices, locale),
          },
          {
            id: 'open',
            label: t('openNotices'),
            icon: <CircleDotIcon aria-hidden="true" />,
            value: formatNumber(lead.stats.openNotices, locale),
          },
        ]}
      />
      <div className="bg-background flex-1">
        <Container className="flex flex-col gap-5 pb-12 sm:pb-16">
          <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1fr)_22rem]">
            <div className="flex min-w-0 flex-col gap-5">
              {lead.bio === null && lead.summary === null ? null : (
                <DetailSection title={t('aboutTitle')}>
                  <p className="text-sm leading-relaxed whitespace-pre-line">
                    {lead.bio ?? lead.summary}
                  </p>
                  {lead.bio === null ? (
                    <p className="text-muted-foreground mt-3 text-xs">{t('summaryNote')}</p>
                  ) : null}
                </DetailSection>
              )}
              <TeamLeadProjects projects={lead.projects} />
              <section aria-labelledby="lead-notices" className="flex flex-col gap-3">
                <h2 id="lead-notices" className="text-display text-heading text-[0.9375rem]">
                  {t('noticesTitle')}
                </h2>
                {lead.notices.length === 0 ? (
                  <p className="border-heading text-muted-foreground border-t pt-3 text-sm">
                    {t('noNotices')}
                  </p>
                ) : (
                  <div className="bg-card">
                    <TenderLedgerColumns />
                    <ol className="divide-y border-b">
                      {lead.notices.map((notice) => (
                        <li key={notice.id}>
                          <TenderLedgerRow tender={notice} />
                        </li>
                      ))}
                    </ol>
                  </div>
                )}
              </section>
            </div>
            <aside className="flex flex-col gap-5 lg:sticky lg:top-20">
              <TeamLeadContact lead={lead} />
            </aside>
          </div>
        </Container>
      </div>
    </>
  );
}
