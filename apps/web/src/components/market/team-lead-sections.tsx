import type { TeamLeadDetail } from '@pintell/contracts';
import { Badge, KeyValueList } from '@pintell/ui';
import { useLocale, useTranslations } from 'next-intl';

import { ExternalLink } from '@/components/common/external-link';
import { Link } from '@/i18n/navigation';
import { DEFAULT_TIME_ZONE } from '@/i18n/request';
import { formatInstant } from '@/lib/format/dates';
import { formatMoney } from '@/lib/format/numbers';
import { upstreamLabel } from '@/lib/i18n/upstream';
import { routes } from '@/lib/routes';

import { DetailSection } from './detail-section';

/** The projects a team lead is named on, with their financing where the Bank published it. */
export function TeamLeadProjects({ projects }: { projects: TeamLeadDetail['projects'] }) {
  const t = useTranslations('webCompanies.teamLead');
  const locale = useLocale();
  return (
    <DetailSection title={t('projectsTitle')} flush>
      {projects.length === 0 ? (
        <p className="text-muted-foreground p-4 text-sm">{t('noProjects')}</p>
      ) : (
        <ul className="divide-y">
          {projects.map((project) => (
            <li
              key={project.id}
              className="flex flex-col gap-1 px-4 py-3 text-sm sm:flex-row sm:items-start sm:justify-between sm:gap-6"
            >
              <div className="flex min-w-0 flex-col gap-0.5">
                <Link
                  href={routes.project(project.id)}
                  className="text-foreground font-semibold underline-offset-2 hover:underline"
                >
                  {project.name}
                </Link>
                <span className="text-muted-foreground text-xs">
                  {[
                    project.id,
                    project.country === null
                      ? null
                      : upstreamLabel(locale, 'country', project.country),
                    project.implementingAgency,
                  ]
                    .filter((part) => part !== null)
                    .join(' · ')}
                </span>
              </div>
              {project.totalAmount === null ? null : (
                <span className="text-heading shrink-0 font-semibold tabular-nums sm:text-right">
                  {formatMoney(project.totalAmount, locale)}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
    </DetailSection>
  );
}

/**
 * The contact card of a team lead: only what the Bank publishes (title, unit,
 * duty station, work address and public links), when it was looked up, and
 * what the page deliberately leaves out.
 */
export function TeamLeadContact({ lead }: { lead: TeamLeadDetail }) {
  const t = useTranslations('webCompanies.teamLead');
  const enums = useTranslations('enums');
  const locale = useLocale();
  const checked =
    lead.checkedAt === null ? null : formatInstant(lead.checkedAt, locale, DEFAULT_TIME_ZONE);
  return (
    <DetailSection title={t('published')}>
      {checked === null ? (
        <p className="text-muted-foreground text-sm">{t('notChecked')}</p>
      ) : (
        <div className="flex flex-col gap-4">
          <KeyValueList
            layout="stacked"
            items={[
              { id: 'title', label: t('jobTitle'), value: lead.title },
              { id: 'unit', label: t('unit'), value: lead.unit },
              { id: 'station', label: t('dutyStation'), value: lead.countryOffice },
              {
                id: 'email',
                label: t('workEmail'),
                value:
                  lead.workEmail === null ? (
                    t('noEmail')
                  ) : (
                    <span className="flex flex-col items-start gap-1.5">
                      <a
                        href={`mailto:${lead.workEmail}`}
                        className="text-foreground font-semibold break-all underline-offset-2 hover:underline"
                      >
                        {lead.workEmail}
                      </a>
                      {lead.emailSource === null ? null : (
                        <Badge
                          variant={
                            lead.emailSource === 'verified' ? 'success-light' : 'warning-light'
                          }
                        >
                          {enums(`emailSource.${lead.emailSource}`)}
                        </Badge>
                      )}
                    </span>
                  ),
              },
            ]}
          />
          {lead.bankPageUrl === null && lead.links.length === 0 ? null : (
            <div className="flex flex-col gap-1.5 border-t pt-3 text-sm">
              {lead.bankPageUrl === null ? null : (
                <ExternalLink href={lead.bankPageUrl}>{t('bankPage')}</ExternalLink>
              )}
              {lead.links.map((link) => (
                <ExternalLink key={link.url} href={link.url}>
                  {t('profile')}
                </ExternalLink>
              ))}
            </div>
          )}
          <p className="text-muted-foreground text-xs">
            {t('checked', { time: `${checked.date}, ${checked.time}` })}
          </p>
        </div>
      )}
      <p className="text-muted-foreground mt-4 border-t pt-3 text-xs">
        <span className="text-foreground font-semibold">{t('scopeTitle')}. </span>
        {t('scopeBody')}
      </p>
    </DetailSection>
  );
}
