import type { ContactGroup, ProjectDetail, ProjectSummary } from '@pintell/contracts';
import { Button, cn, KeyValueList } from '@pintell/ui';
import { FolderKanbanIcon } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';

import { ExternalLink } from '@/components/common/external-link';
import { Link } from '@/i18n/navigation';
import { formatCalendarDate } from '@/lib/format/dates';
import { formatMoney } from '@/lib/format/numbers';
import { upstreamLabel } from '@/lib/i18n/upstream';
import { nameAtAddress } from '@/lib/tenders/contact-tiers';
import type { DetailViewer } from '@/lib/tenders/opportunity-blocks';
import { routes } from '@/lib/routes';

import { CollapsibleText } from './collapsible-text';
import { OpportunityBlock } from './opportunity-block';
import { ProjectTenders } from './project-tenders';

function TeamLeads({ leads }: { leads: ProjectSummary['teamLeads'] }) {
  return (
    <span className="flex flex-wrap gap-x-3">
      {leads.map((lead) =>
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
  );
}

/**
 * The parent project as the bank records it: what it is, its cost, the bank
 * staff and officer accountable for it, its documents and its other tenders.
 * A notice naming a project that is not mirrored yet says so instead.
 */
export function ProjectCard({
  project,
  projectId,
  detail,
  contacts,
  currentTenderId,
  viewer,
}: {
  project: ProjectSummary | null;
  projectId: string | null;
  /** The project with its notices, for the other tenders; null when it could not be read. */
  detail: ProjectDetail | null;
  /** The tender's contacts, to name the project officer the bank gives only an address for. */
  contacts: readonly ContactGroup[];
  currentTenderId: string;
  viewer: DetailViewer;
}) {
  const locale = useLocale();
  const t = useTranslations('webTenders.project');
  const enums = useTranslations('enums');
  const more = useTranslations('common.action');
  const icon = <FolderKanbanIcon aria-hidden="true" />;
  if (project === null) {
    return projectId === null ? null : (
      <OpportunityBlock
        id="project"
        viewer={viewer}
        title={t('title', { id: projectId })}
        icon={icon}
      >
        <p className="text-muted-foreground text-sm">{t('notMirrored')}</p>
      </OpportunityBlock>
    );
  }
  const date = (value: string | null) =>
    value === null ? null : formatCalendarDate(value, locale);
  const money = (value: ProjectSummary['totalAmount']) =>
    value === null ? null : formatMoney(value, locale);
  const esrs = project.esrs;
  const esrsUrl = esrs === null ? null : (esrs.pdfUrl ?? esrs.pageUrl);
  const officer =
    project.contactEmail === null ? null : nameAtAddress(contacts, project.contactEmail);
  return (
    <OpportunityBlock
      id="project"
      viewer={viewer}
      title={t('title', { id: project.id })}
      icon={icon}
    >
      <div className="flex flex-col gap-4">
        <p className="text-heading font-display text-base font-semibold">{project.name}</p>
        {project.description === null ? null : (
          <CollapsibleText
            text={project.description}
            labels={{ expand: more('showMore'), collapse: more('showLess') }}
          />
        )}
        <KeyValueList
          items={[
            {
              id: 'status',
              label: t('status'),
              value:
                project.status === null ? null : upstreamLabel(locale, 'status', project.status),
            },
            { id: 'total', label: t('total'), value: money(project.totalAmount) },
            { id: 'commitment', label: t('commitment'), value: money(project.commitmentAmount) },
            { id: 'agency', label: t('agency'), value: project.implementingAgency },
            { id: 'instrument', label: t('instrument'), value: project.lendingInstrument },
            { id: 'approval', label: t('approval'), value: date(project.boardApprovalDate) },
            { id: 'closing', label: t('closing'), value: date(project.closingDate) },
            {
              id: 'leads',
              label: t('teamLeads'),
              value:
                project.teamLeads.length === 0 ? null : <TeamLeads leads={project.teamLeads} />,
            },
            {
              id: 'officer',
              // The bank publishes only an address; the name is shown when the tender's contacts give it.
              label: officer === null ? t('officerEmail') : t('officer'),
              value:
                project.contactEmail === null ? null : (
                  <span className="flex flex-col gap-0.5">
                    {officer === null ? null : <span>{officer}</span>}
                    <a
                      href={`mailto:${project.contactEmail}`}
                      className={cn(
                        'text-link break-all hover:underline',
                        officer !== null && 'text-xs font-normal',
                      )}
                    >
                      {project.contactEmail}
                    </a>
                  </span>
                ),
            },
            {
              id: 'sectors',
              label: t('sectors'),
              value:
                project.sectorKeys.length > 0
                  ? project.sectorKeys.map((sector) => enums(`sector.${sector}`)).join(', ')
                  : project.sectors.length === 0
                    ? null
                    : project.sectors.join(', '),
            },
            {
              id: 'esrs',
              label: t('esrs'),
              value:
                esrs === null ? null : esrsUrl === null ? (
                  esrs.title
                ) : (
                  <ExternalLink href={esrsUrl}>{esrs.title}</ExternalLink>
                ),
            },
          ]}
        />
        <div className="flex flex-wrap items-center gap-3 border-t pt-4">
          <Button
            asChild
            variant="outline"
            size="sm"
            className="max-sm:h-auto max-sm:min-h-11 max-sm:py-2 max-sm:whitespace-normal"
          >
            <Link href={routes.project(project.id)}>
              {t('viewProject')} ({t('documents', { count: project.documentsCount })})
            </Link>
          </Button>
          {project.projectUrl === null ? null : (
            <ExternalLink href={project.projectUrl} className="text-sm">
              {t('openProject')}
            </ExternalLink>
          )}
        </div>
        {detail === null ? null : (
          <ProjectTenders
            projectId={project.id}
            notices={detail.notices}
            total={detail.noticesTotal}
            currentId={currentTenderId}
          />
        )}
      </div>
    </OpportunityBlock>
  );
}
