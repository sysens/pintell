import type { Expert } from '@pintell/contracts';
import {
  Badge,
  SafeHtml,
  Timeline,
  TimelineContent,
  TimelineDate,
  TimelineHeader,
  TimelineIndicator,
  TimelineItem,
  TimelineSeparator,
  TimelineTitle,
} from '@pintell/ui';
import { useLocale, useTranslations } from 'next-intl';
import type { ReactNode } from 'react';

import { DetailSection } from '@/components/market/detail-section';
import { formatCalendarDate } from '@/lib/format/dates';

function usePeriod(): (
  start: string | null,
  end: string | null,
  ongoing?: boolean,
) => string | null {
  const t = useTranslations('webExperts.profile');
  const locale = useLocale();
  return (start, end, ongoing) => {
    if (start === null && end === null) {
      return null;
    }
    const from = start === null ? '…' : formatCalendarDate(start, locale);
    const to =
      end === null ? (ongoing === true ? t('present') : '…') : formatCalendarDate(end, locale);
    return `${from} — ${to}`;
  };
}

/** One entry of a profile timeline: the period on top, a ring on the rail, the facts below. */
function Entry({
  step,
  period,
  current,
  title,
  children,
}: {
  step: number;
  period: string | null;
  current: boolean;
  title: ReactNode;
  children?: ReactNode;
}) {
  return (
    <TimelineItem
      step={step}
      role="listitem"
      className="group-data-[orientation=vertical]/timeline:ms-7"
    >
      <TimelineHeader>
        <TimelineSeparator className="bg-border group-data-[orientation=vertical]/timeline:-left-5" />
        {period === null ? null : (
          <TimelineDate className="label-mono text-signal-foreground tabular-nums">
            {period}
          </TimelineDate>
        )}
        <TimelineIndicator
          className={
            current
              ? 'border-signal bg-signal top-0.5 size-3 rounded-none group-data-[orientation=vertical]/timeline:-left-5'
              : 'border-foreground bg-background top-0.5 size-3 rounded-none group-data-[orientation=vertical]/timeline:-left-5'
          }
        />
        <TimelineTitle className="text-heading text-base leading-snug font-semibold">
          {title}
        </TimelineTitle>
      </TimelineHeader>
      {children === undefined ? null : (
        <TimelineContent className="text-foreground mt-1 flex flex-col gap-1.5">
          {children}
        </TimelineContent>
      )}
    </TimelineItem>
  );
}

/** Engagements, newest first as stored, on a ReUI Timeline; descriptions render through SafeHtml. */
export function ExperienceSection({ experiences }: { experiences: Expert['experiences'] }) {
  const t = useTranslations('webExperts.profile');
  const period = usePeriod();
  if (experiences.length === 0) {
    return null;
  }
  return (
    <DetailSection id="experience" title={t('experience')}>
      <Timeline defaultValue={0} role="list" className="pl-1">
        {experiences.map((experience, index) => (
          <Entry
            key={index}
            step={index + 1}
            period={period(experience.startDate, experience.endDate, true)}
            current={experience.endDate === null && experience.startDate !== null}
            title={
              <>
                {experience.jobTitle?.name ?? t('untitledRole')}
                {experience.company === null ? null : (
                  <span className="label-mono text-muted-foreground mt-1 block">
                    {experience.company.name}
                  </span>
                )}
              </>
            }
          >
            {experience.region === null ? null : (
              <p className="text-muted-foreground text-xs">{experience.region.name}</p>
            )}
            <SafeHtml html={experience.informationHtml} className="text-sm" />
          </Entry>
        ))}
      </Timeline>
    </DetailSection>
  );
}

export function EducationSection({ educations }: { educations: Expert['educations'] }) {
  const t = useTranslations('webExperts.profile');
  const enums = useTranslations('enums.degree');
  const period = usePeriod();
  if (educations.length === 0) {
    return null;
  }
  return (
    <DetailSection id="education" title={t('education')}>
      <Timeline defaultValue={0} role="list" className="pl-1">
        {educations.map((education, index) => (
          <Entry
            key={index}
            step={index + 1}
            period={period(education.startDate, education.endDate)}
            current={false}
            title={
              [education.degree === null ? null : enums(education.degree), education.fieldOfStudy]
                .filter((part) => part !== null)
                .join(', ') || t('education')
            }
          >
            {education.institution === null ? null : (
              <p className="text-sm">{education.institution.name}</p>
            )}
            {education.grade === null ? null : (
              <p className="text-muted-foreground text-xs">
                {t('grade', { grade: education.grade })}
              </p>
            )}
            {education.description === null ? null : (
              <p className="text-muted-foreground text-xs whitespace-pre-line">
                {education.description}
              </p>
            )}
          </Entry>
        ))}
      </Timeline>
    </DetailSection>
  );
}

/** Positions, skills and languages: what a vendor matches against a key-expert position. */
export function SkillsSection({ expert }: { expert: Expert }) {
  const t = useTranslations('webExperts.profile');
  const enums = useTranslations('enums');
  const terms = [...expert.jobs, ...expert.skills];
  if (terms.length === 0 && expert.languages.length === 0) {
    return null;
  }
  return (
    <DetailSection id="skills" title={t('skills')}>
      <div className="grid grid-cols-1 gap-5 md:grid-cols-[minmax(0,1fr)_16rem]">
        {terms.length === 0 ? null : (
          <div className="flex flex-wrap content-start gap-1.5">
            {terms.map((term) => (
              <Badge
                key={term.id}
                variant="outline"
                size="lg"
                radius="full"
                className="label-mono border-border-strong px-3"
              >
                {term.name}
              </Badge>
            ))}
          </div>
        )}
        {expert.languages.length === 0 ? null : (
          <div className="flex flex-col gap-2 md:border-l md:pl-5">
            <h3 className="label-mono text-muted-foreground">{t('languages')}</h3>
            <ul className="flex flex-col gap-2 text-sm">
              {expert.languages.map((language) => (
                <li key={language.language.id} className="flex flex-wrap items-center gap-1.5">
                  <span className="text-heading font-semibold">{language.language.name}</span>
                  {language.level === null ? null : (
                    <Badge variant="info-light">{enums(`cefrLevel.${language.level}`)}</Badge>
                  )}
                  {language.proficiency === null ? null : (
                    <Badge variant="outline">
                      {enums(`languageProficiency.${language.proficiency}`)}
                    </Badge>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </DetailSection>
  );
}

/** Certificates and professional memberships, side by side where there is room. */
export function CredentialsSection({ expert }: { expert: Expert }) {
  const t = useTranslations('webExperts.profile');
  const locale = useLocale();
  const period = usePeriod();
  const { certificates, organizations } = expert;
  if (certificates.length === 0 && organizations.length === 0) {
    return null;
  }
  return (
    <DetailSection id="credentials" title={t('credentials')}>
      <div className="grid gap-6 md:grid-cols-2">
        {certificates.length === 0 ? null : (
          <div className="flex flex-col gap-2">
            <h3 className="label-mono text-muted-foreground">{t('certificates')}</h3>
            <ul className="flex flex-col gap-3 text-sm">
              {certificates.map((certificate, index) => (
                <li key={index} className="flex flex-col gap-0.5">
                  <span className="text-heading font-semibold">{certificate.certificate.name}</span>
                  <span className="text-muted-foreground text-xs">
                    {[
                      certificate.issuer?.name ?? null,
                      certificate.issuedOn === null
                        ? null
                        : formatCalendarDate(certificate.issuedOn, locale),
                      certificate.credentialId === null
                        ? null
                        : t('credential', { id: certificate.credentialId }),
                    ]
                      .filter((part) => part !== null)
                      .join(' / ')}
                  </span>
                  {certificate.purpose === null ? null : (
                    <span className="text-xs">{certificate.purpose}</span>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}
        {organizations.length === 0 ? null : (
          <div className="flex flex-col gap-2">
            <h3 className="label-mono text-muted-foreground">{t('organizations')}</h3>
            <ul className="flex flex-col gap-3 text-sm">
              {organizations.map((membership, index) => (
                <li key={index} className="flex flex-col gap-0.5">
                  <span className="text-heading font-semibold">{membership.organization.name}</span>
                  <span className="text-muted-foreground text-xs tabular-nums">
                    {period(membership.startDate, membership.endDate, true)}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </DetailSection>
  );
}
