import { Badge, Button, KeyValueList } from '@pintell/ui';
import {
  BanknoteIcon,
  BuildingIcon,
  CalendarCheckIcon,
  CalendarIcon,
  ExternalLinkIcon,
  FileTextIcon,
  InfoIcon,
  ListIcon,
  MapPinIcon,
} from 'lucide-react';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { ExternalLink } from '@/components/common/external-link';
import { MembersOnly } from '@/components/common/members-only';
import { Container } from '@/components/layout/container';
import { PendingRefresh } from '@/components/market/pending-refresh';
import { ProjectRadarPanel } from '@/components/market/project-radar';
import { ProjectDocuments } from '@/components/market/project-documents';
import { RecordHeader } from '@/components/market/record-header';
import { PanelFrame } from '@/components/tender-detail/panel-frame';
import { FunderMark } from '@/components/tenders/funder-mark';
import { TenderLedgerColumns, TenderLedgerRow } from '@/components/tenders/tender-ledger-row';
import { withLocale } from '@/i18n/locale-path';
import { Link } from '@/i18n/navigation';
import { resolveLocale } from '@/i18n/params';
import { formatCalendarDate } from '@/lib/format/dates';
import { formatMoney } from '@/lib/format/numbers';
import { upstreamLabel } from '@/lib/i18n/upstream';
import { loadProject, loadProjectRadar } from '@/lib/market/load';
import { routes } from '@/lib/routes';
import { pageMetadata } from '@/lib/seo/metadata';
import { EMPTY_TENDER_QUERY, tendersHref } from '@/lib/tenders/filters';
import { radarView } from '@/lib/tenders/radar-view';

type Props = PageProps<'/[locale]/projects/[id]'>;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const locale = await resolveLocale(params);
  const { id } = await params;
  const result = await loadProject(id);
  const t = await getTranslations({ locale, namespace: 'webCompanies.project' });
  const ready = result.ok && result.data.state === 'ready' ? result.data.project : null;
  return pageMetadata({
    locale,
    path: routes.project(id),
    title: ready?.name ?? t('metaTitle', { id }),
    description: t('metaDescription', { name: ready?.name ?? id }),
    noIndex: ready === null,
  });
}

export default async function ProjectPage({ params }: Props) {
  const locale = await resolveLocale(params);
  const { id } = await params;
  const result = await loadProject(id);
  const t = await getTranslations('webCompanies.project');
  const a11y = await getTranslations('common.a11y');
  const enums = await getTranslations('enums');
  const crumbs = [
    {
      href: routes.tenders,
      label: (await getTranslations('webTenders.detail'))('breadcrumbTenders'),
    },
    { label: t('breadcrumb', { id }) },
  ];
  if (!result.ok || result.data.state === 'pending') {
    return (
      <>
        <RecordHeader title={t('metaTitle', { id })} crumbs={crumbs} />
        <div className="bg-canvas flex-1">
          <Container className="flex flex-col gap-3 py-8">
            {result.ok ? (
              <PanelFrame title={t('pendingTitle')} icon={<InfoIcon aria-hidden="true" />}>
                <PendingRefresh message={t('pendingBody')} />
              </PanelFrame>
            ) : (
              <MembersOnly
                access={result.access}
                returnTo={withLocale(routes.project(id), locale)}
              />
            )}
          </Container>
        </div>
      </>
    );
  }
  const project = result.data.project;
  const radar = radarView(await loadProjectRadar(id), new Date().toISOString().slice(0, 10));
  const date = (value: string | null) =>
    value === null ? null : formatCalendarDate(value, locale);
  const money = project.totalAmount === null ? null : formatMoney(project.totalAmount, locale);
  return (
    <>
      <RecordHeader
        tone="stage"
        capitals={false}
        title={project.name}
        eyebrow={t('breadcrumb', { id: project.id })}
        crumbs={crumbs}
        meta={
          <>
            <Badge variant="outline" size="lg" radius="full" className="text-foreground">
              <FunderMark source={project.source} size="badge" />
              {enums(`sourceShort.${project.source}`)}
            </Badge>
            {project.status === null ? null : (
              <Badge variant="secondary" size="lg" radius="full">
                {upstreamLabel(locale, 'status', project.status)}
              </Badge>
            )}
          </>
        }
        actions={
          project.projectUrl === null ? undefined : (
            <Button asChild variant="outline" className="max-sm:h-11 max-sm:w-full">
              <a href={project.projectUrl} target="_blank" rel="noopener noreferrer">
                {t('projectPage')}
                <ExternalLinkIcon aria-hidden="true" />
                <span className="sr-only"> {a11y('newTab')}</span>
              </a>
            </Button>
          )
        }
        factsLabel={t('overview')}
        facts={[
          {
            id: 'country',
            label: t('country'),
            icon: <MapPinIcon aria-hidden="true" />,
            value:
              project.country === null ? null : upstreamLabel(locale, 'country', project.country),
          },
          {
            id: 'total',
            label: t('total'),
            icon: <BanknoteIcon aria-hidden="true" />,
            value: money === null ? null : <span className="tabular-nums">{money}</span>,
          },
          {
            id: 'commitment',
            label: t('commitment'),
            icon: <BanknoteIcon aria-hidden="true" />,
            value:
              project.commitmentAmount === null ? null : (
                <span className="tabular-nums">
                  {formatMoney(project.commitmentAmount, locale)}
                </span>
              ),
          },
          {
            id: 'approval',
            label: t('approval'),
            icon: <CalendarIcon aria-hidden="true" />,
            value: date(project.boardApprovalDate),
          },
          {
            id: 'closing',
            label: t('closing'),
            icon: <CalendarCheckIcon aria-hidden="true" />,
            value: date(project.closingDate),
          },
          {
            id: 'agency',
            label: t('agency'),
            icon: <BuildingIcon aria-hidden="true" />,
            value: project.implementingAgency,
          },
        ]}
      />
      <div className="bg-background flex-1">
        <Container className="grid grid-cols-1 items-start gap-5 pb-12 lg:grid-cols-[minmax(0,1fr)_21rem] lg:pb-16">
          <div className="flex min-w-0 flex-col gap-5">
            <PanelFrame
              id="project-notices"
              title={t('noticesTitle')}
              icon={<ListIcon aria-hidden="true" />}
              flush
              action={
                project.noticesTotal > project.notices.length ? (
                  <Link
                    href={tendersHref({
                      ...EMPTY_TENDER_QUERY,
                      focus: false,
                      projectId: project.id,
                    })}
                    className="text-link focus-visible:ring-ring rounded-sm text-xs font-semibold outline-none hover:underline focus-visible:ring-2"
                  >
                    {t('allNotices', { count: project.noticesTotal })}
                  </Link>
                ) : undefined
              }
            >
              {project.notices.length === 0 ? (
                <p className="text-muted-foreground p-4 text-sm">{t('noNotices')}</p>
              ) : (
                <>
                  <TenderLedgerColumns />
                  <ol className="divide-y">
                    {project.notices.map((notice) => (
                      <li key={notice.id}>
                        <TenderLedgerRow tender={notice} />
                      </li>
                    ))}
                  </ol>
                </>
              )}
            </PanelFrame>
            {radar === null ? null : <ProjectRadarPanel view={radar} projectId={project.id} />}
            <PanelFrame
              id="project-documents"
              title={t('documentsTitle')}
              icon={<FileTextIcon aria-hidden="true" />}
              flush
            >
              <ProjectDocuments documents={project.documents} locale={locale} />
            </PanelFrame>
          </div>
          <aside aria-label={t('overview')} className="flex flex-col gap-5 lg:sticky lg:top-6">
            <PanelFrame title={t('overview')} icon={<InfoIcon aria-hidden="true" />}>
              <KeyValueList
                layout="stacked"
                items={[
                  {
                    id: 'status',
                    label: t('status'),
                    value:
                      project.status === null
                        ? null
                        : upstreamLabel(locale, 'status', project.status),
                  },
                  { id: 'instrument', label: t('instrument'), value: project.lendingInstrument },
                  {
                    id: 'leads',
                    label: t('teamLeads'),
                    value:
                      project.teamLeads.length === 0 ? null : (
                        <span className="flex flex-col">
                          {project.teamLeads.map((lead) =>
                            lead.slug === null ? (
                              <span key={lead.name}>{lead.name}</span>
                            ) : (
                              <Link
                                key={lead.name}
                                href={routes.teamLead(lead.slug)}
                                className="text-link hover:underline"
                              >
                                {lead.name}
                              </Link>
                            ),
                          )}
                        </span>
                      ),
                  },
                  {
                    id: 'sectors',
                    label: t('sectors'),
                    value: project.sectors.length === 0 ? null : project.sectors.join(', '),
                  },
                  {
                    id: 'themes',
                    label: t('themes'),
                    value: project.themes.length === 0 ? null : project.themes.join(', '),
                  },
                  {
                    id: 'esrs',
                    label: t('esrs'),
                    value:
                      project.esrs === null ? null : project.esrs.pdfUrl === null &&
                        project.esrs.pageUrl === null ? (
                        project.esrs.title
                      ) : (
                        <ExternalLink href={project.esrs.pdfUrl ?? project.esrs.pageUrl ?? ''}>
                          {project.esrs.title}
                        </ExternalLink>
                      ),
                  },
                ]}
              />
            </PanelFrame>
          </aside>
        </Container>
      </div>
    </>
  );
}
