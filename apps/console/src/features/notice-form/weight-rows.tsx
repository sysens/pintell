'use client';

import { EXPERT_ORIGINS, PERSONNEL_ASPECTS } from '@pintell/contracts';
import { useTranslations } from 'next-intl';

import { RowList } from '@/features/expert-form/row-list';
import { NO_PROBLEMS as NO_ROW_PROBLEMS } from '@/features/expert-form/validate';

import { EnumSelect } from './choice-controls';
import { ListProblem, NoticeField, TextField, type FormBinding } from './controls';
import { newPersonnelWeight } from './empty-draft';
import { rowFieldKey } from './validate';

/** How an expert's CV is weighted per origin: the aspect, the funder's wording and a percentage. */
export function WeightRows({ form }: { form: FormBinding }) {
  const t = useTranslations('consoleNoticeForm');
  const tEnums = useTranslations('enums');
  const { problems } = form;
  return (
    <>
      <RowList
        rows={form.draft.personnelWeights}
        onChange={(update) => {
          form.update((current) => ({ personnelWeights: update(current.personnelWeights) }));
        }}
        problems={NO_ROW_PROBLEMS}
        listProblem={undefined}
        create={newPersonnelWeight}
        labels={{
          add: t('row.add.weight'),
          empty: t('row.empty.weight'),
          row: (index) => t('row.label.weight', { index }),
        }}
        renderRow={(row, set) => {
          const at = (field: string) => problems.get(rowFieldKey(row.key, field));
          return (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <NoticeField label={t('field.origin')} problem={at('origin')}>
                {(control) => (
                  <EnumSelect
                    control={control}
                    value={row.origin}
                    options={EXPERT_ORIGINS.map((origin) => ({
                      value: origin,
                      label: tEnums(`expertOrigin.${origin}`),
                    }))}
                    onChange={(origin) => {
                      set({ origin });
                    }}
                  />
                )}
              </NoticeField>
              <NoticeField label={t('field.aspect')} problem={at('aspect')}>
                {(control) => (
                  <EnumSelect
                    control={control}
                    value={row.aspect}
                    options={PERSONNEL_ASPECTS.map((aspect) => ({
                      value: aspect,
                      label: tEnums(`personnelAspect.${aspect}`),
                    }))}
                    onChange={(aspect) => {
                      set({ aspect });
                    }}
                  />
                )}
              </NoticeField>
              <TextField
                label={t('field.weightLabel')}
                required
                maxLength={300}
                value={row.label}
                problem={at('label')}
                onChange={(label) => {
                  set({ label });
                }}
              />
              <TextField
                label={t('field.weightPercent')}
                kind="number"
                required
                value={row.weightPercent}
                problem={at('weightPercent')}
                onChange={(weightPercent) => {
                  set({ weightPercent });
                }}
              />
            </div>
          );
        }}
      />
      <ListProblem problem={problems.get('opportunity.evaluation.personnelWeights')} />
    </>
  );
}
