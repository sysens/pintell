'use client';

import { useTranslations } from 'next-intl';
import { useId, useMemo } from 'react';

import { SectionCard } from '@/components/data/section-card';

import { bindText, TextField, type FormBinding } from './controls';

/**
 * "Sanalar va muddat": publication, submission and the deadline as published — a date, a
 * local clock and the zone it is read in. The zone field suggests every IANA zone this
 * browser knows; left empty, the funder's or the country's zone applies.
 */
export function DatesSection({ form }: { form: FormBinding }) {
  const t = useTranslations('consoleNoticeForm');
  const zonesId = useId();
  const zones = useMemo(() => Intl.supportedValuesOf('timeZone'), []);

  return (
    <SectionCard title={t('section.dates')}>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <TextField label={t('field.noticeDate')} kind="date" {...bindText(form, 'noticeDate')} />
        <TextField
          label={t('field.submissionDate')}
          kind="date"
          {...bindText(form, 'submissionDate')}
        />
        <TextField
          label={t('field.deadlineDate')}
          kind="date"
          className="lg:col-start-1"
          {...bindText(form, 'deadlineDate')}
        />
        <TextField
          label={t('field.deadlineTime')}
          kind="time"
          hint={t('hint.deadlineTime')}
          {...bindText(form, 'deadlineTime')}
        />
        <TextField
          label={t('field.deadlineTimeZone')}
          hint={t('hint.deadlineTimeZone')}
          maxLength={64}
          list={zonesId}
          {...bindText(form, 'deadlineTimeZone')}
        />
        <datalist id={zonesId}>
          {zones.map((zone) => (
            <option key={zone} value={zone} />
          ))}
        </datalist>
      </div>
    </SectionCard>
  );
}
