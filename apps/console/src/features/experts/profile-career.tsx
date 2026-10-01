'use client';

import type { ConsoleExpert } from '@pintell/contracts';
import { SafeHtml } from '@pintell/ui';
import { useTranslations } from 'next-intl';
import { useCallback, type ReactNode } from 'react';

import { SectionCard } from '@/components/data/section-card';
import { useFormat } from '@/lib/format/use-format';

/** Inline facts separated by a middle dot drawn in CSS, so no separator text is hard-coded. */
export const DOT_SEPARATED =
  "flex flex-wrap gap-x-1.5 [&>*+*]:before:mr-1.5 [&>*+*]:before:text-muted-foreground [&>*+*]:before:content-['·']";

/** "12 Jan 2019 — present" from calendar dates; null when neither end is known. */
export function usePeriod(): (start: string | null, end: string | null) => string | null {
  const t = useTranslations('consoleExperts.profile');
  const format = useFormat();
  return useCallback(
    (start: string | null, end: string | null) =>
      start === null && end === null
        ? null
        : t('period', {
            start: start === null ? t('unknownDate') : format.calendarDate(start),
            end: end === null ? t('present') : format.calendarDate(end),
          }),
    [t, format],
  );
}

/** A section listing entries, or the "none recorded" line. */
export function EntryList({ empty, children }: { empty: boolean; children: ReactNode }) {
  const t = useTranslations('consoleExperts.profile');
  return empty ? (
    <p className="text-muted-foreground text-sm">{t('none')}</p>
  ) : (
    <ul className="flex flex-col divide-y">{children}</ul>
  );
}

export function ExperienceSection({ experiences }: { experiences: ConsoleExpert['experiences'] }) {
  const t = useTranslations('consoleExperts.profile');
  const period = usePeriod();
  return (
    <SectionCard title={t('experience')}>
      <EntryList empty={experiences.length === 0}>
        {experiences.map((row, index) => {
          const when = period(row.startDate, row.endDate);
          const where = [row.company?.name, row.region?.name].filter(
            (part): part is string => part !== undefined,
          );
          return (
            // Entries have no id of their own; their position is the profile's order.
            <li key={index} className="flex flex-col gap-1 py-3 first:pt-0 last:pb-0">
              <p className="text-heading font-semibold">{row.jobTitle?.name ?? t('untitled')}</p>
              {where.length === 0 ? null : (
                <p className={`${DOT_SEPARATED} text-sm`}>
                  {where.map((part, position) => (
                    <span key={position}>{part}</span>
                  ))}
                </p>
              )}
              {when === null ? null : <p className="text-muted-foreground text-xs">{when}</p>}
              <SafeHtml html={row.informationHtml} className="text-sm" />
            </li>
          );
        })}
      </EntryList>
    </SectionCard>
  );
}

export function EducationSection({ educations }: { educations: ConsoleExpert['educations'] }) {
  const t = useTranslations('consoleExperts.profile');
  const tDegree = useTranslations('enums.degree');
  const period = usePeriod();
  return (
    <SectionCard title={t('education')}>
      <EntryList empty={educations.length === 0}>
        {educations.map((row, index) => {
          const title = [row.degree === null ? null : tDegree(row.degree), row.fieldOfStudy].filter(
            (part): part is string => part !== null,
          );
          const when = period(row.startDate, row.endDate);
          const facts = [when, row.grade === null ? null : t('grade', { grade: row.grade })].filter(
            (part): part is string => part !== null,
          );
          return (
            <li key={index} className="flex flex-col gap-1 py-3 first:pt-0 last:pb-0">
              {title.length === 0 ? null : (
                <p className={`${DOT_SEPARATED} text-heading font-semibold`}>
                  {title.map((part, position) => (
                    <span key={position}>{part}</span>
                  ))}
                </p>
              )}
              {row.institution === null ? null : <p className="text-sm">{row.institution.name}</p>}
              {facts.length === 0 ? null : (
                <p className={`${DOT_SEPARATED} text-muted-foreground text-xs`}>
                  {facts.map((part, position) => (
                    <span key={position}>{part}</span>
                  ))}
                </p>
              )}
              {row.description === null ? null : (
                <p className="text-sm whitespace-pre-line">{row.description}</p>
              )}
            </li>
          );
        })}
      </EntryList>
    </SectionCard>
  );
}
