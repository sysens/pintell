'use client';

import { BUDGET_TYPES, type BudgetType } from '@pintell/contracts';
import { useTranslations } from 'next-intl';

import { SectionCard } from '@/components/data/section-card';
import { OptionalSelect } from '@/features/expert-form/form-field';

import { bindText, NoticeField, TextField, type FormBinding } from './controls';
import { CostItemRows } from './cost-item-rows';
import type { DraftTextKey } from './draft';
import { SubSection } from './sub-section';

function BudgetTypeField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: BudgetType | null;
  onChange: (value: BudgetType | null) => void;
}) {
  const tEnums = useTranslations('enums.budgetType');
  return (
    <NoticeField label={label}>
      {(control) => (
        <OptionalSelect
          control={control}
          value={value}
          options={BUDGET_TYPES.map((type) => ({ value: type, label: tEnums(type) }))}
          onChange={onChange}
        />
      )}
    </NoticeField>
  );
}

/**
 * "Byudjet": the stated amount with its currency and whether it is an estimate or a
 * ceiling, then the funder's cost estimate when it publishes one (lines, subtotals, total).
 */
export function BudgetSection({ form }: { form: FormBinding }) {
  const t = useTranslations('consoleNoticeForm');
  const { draft, patch } = form;
  // Currency codes are upper case; typing them so saves a surprise on save.
  const currency = (name: DraftTextKey, path: string) => {
    const bound = bindText(form, name, path);
    return {
      ...bound,
      onChange: (value: string) => {
        bound.onChange(value.toUpperCase());
      },
    };
  };
  const cost = (path: string) => `opportunity.costEstimate.${path}`;

  return (
    <SectionCard title={t('section.budget')} description={t('section.budgetDescription')}>
      <div className="flex flex-col gap-4">
        <div className="grid gap-4 sm:grid-cols-3">
          <TextField
            label={t('field.estimatedValue')}
            kind="number"
            hint={t('hint.amount')}
            {...bindText(form, 'estimatedValue')}
          />
          <TextField
            label={t('field.currency')}
            hint={t('hint.currency')}
            maxLength={3}
            mono
            {...currency('currency', 'currency')}
          />
          <BudgetTypeField
            label={t('field.budgetType')}
            value={draft.budgetType}
            onChange={(budgetType) => {
              patch({ budgetType });
            }}
          />
        </div>
        <SubSection
          title={t('section.costEstimate')}
          description={t('section.costEstimateDescription')}
        >
          <div className="grid gap-4 sm:grid-cols-3">
            <TextField
              label={t('field.currency')}
              hint={t('hint.currency')}
              maxLength={3}
              mono
              {...currency('costCurrency', cost('currency'))}
            />
            <BudgetTypeField
              label={t('field.budgetType')}
              value={draft.costBudgetType}
              onChange={(costBudgetType) => {
                patch({ costBudgetType });
              }}
            />
          </div>
          <CostItemRows form={form} />
          <div className="grid gap-4 sm:grid-cols-3">
            <TextField
              label={t('field.competitiveSubtotal')}
              kind="number"
              {...bindText(form, 'competitiveSubtotal', cost('competitiveSubtotal'))}
            />
            <TextField
              label={t('field.nonCompetitiveSubtotal')}
              kind="number"
              {...bindText(form, 'nonCompetitiveSubtotal', cost('nonCompetitiveSubtotal'))}
            />
            <TextField
              label={t('field.costTotal')}
              kind="number"
              {...bindText(form, 'costTotal', cost('total'))}
            />
          </div>
        </SubSection>
      </div>
    </SectionCard>
  );
}
