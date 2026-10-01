'use client';

import { useTranslations } from 'next-intl';

import { SectionCard } from '@/components/data/section-card';

import { bindText, TextField, type FormBinding } from './controls';
import { CriterionRows } from './criterion-rows';
import { SubSection } from './sub-section';
import { WeightRows } from './weight-rows';

const evaluation = (path: string) => `opportunity.evaluation.${path}`;

/** "Baholash mezonlari": the scored criteria, the total and pass mark, and the CV weights. */
export function EvaluationSection({ form }: { form: FormBinding }) {
  const t = useTranslations('consoleNoticeForm');
  return (
    <SectionCard title={t('section.evaluation')}>
      <div className="flex flex-col gap-4">
        <CriterionRows form={form} />
        <div className="grid gap-4 sm:grid-cols-3">
          <TextField
            label={t('field.totalPoints')}
            kind="number"
            {...bindText(form, 'totalPoints', evaluation('totalPoints'))}
          />
          <TextField
            label={t('field.passThreshold')}
            kind="number"
            {...bindText(form, 'passThreshold', evaluation('passThreshold'))}
          />
        </div>
        <SubSection title={t('section.personnelWeights')}>
          <WeightRows form={form} />
        </SubSection>
      </div>
    </SectionCard>
  );
}
