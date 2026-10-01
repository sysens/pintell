'use client';

import { EVALUATION_PARTS } from '@pintell/contracts';
import { useTranslations } from 'next-intl';

import { RowList } from '@/features/expert-form/row-list';
import { NO_PROBLEMS as NO_ROW_PROBLEMS } from '@/features/expert-form/validate';

import { EnumSelect } from './choice-controls';
import { ListProblem, NoticeField, TextField, type FormBinding } from './controls';
import { newCriterion } from './empty-draft';
import { rowFieldKey } from './validate';

/**
 * Scored lines of the technical evaluation: the line (required), the part it belongs to,
 * the heading it sits under, its points, weight and pass mark, and the evidence asked for.
 */
export function CriterionRows({ form }: { form: FormBinding }) {
  const t = useTranslations('consoleNoticeForm');
  const tPart = useTranslations('enums.evaluationPart');
  const { problems } = form;
  return (
    <>
      <RowList
        rows={form.draft.criteria}
        onChange={(update) => {
          form.update((current) => ({ criteria: update(current.criteria) }));
        }}
        problems={NO_ROW_PROBLEMS}
        listProblem={undefined}
        create={newCriterion}
        labels={{
          add: t('row.add.criterion'),
          empty: t('row.empty.criterion'),
          row: (index) => t('row.label.criterion', { index }),
        }}
        renderRow={(row, set) => {
          const at = (field: string) => problems.get(rowFieldKey(row.key, field));
          return (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <TextField
                label={t('field.criterionLabel')}
                required
                maxLength={500}
                className="sm:col-span-2"
                value={row.label}
                problem={at('label')}
                onChange={(label) => {
                  set({ label });
                }}
              />
              <NoticeField label={t('field.part')} problem={at('part')}>
                {(control) => (
                  <EnumSelect
                    control={control}
                    value={row.part}
                    options={EVALUATION_PARTS.map((part) => ({ value: part, label: tPart(part) }))}
                    onChange={(part) => {
                      set({ part });
                    }}
                  />
                )}
              </NoticeField>
              <TextField
                label={t('field.group')}
                maxLength={300}
                value={row.group}
                problem={at('group')}
                onChange={(group) => {
                  set({ group });
                }}
              />
              <TextField
                label={t('field.maxPoints')}
                kind="number"
                value={row.maxPoints}
                problem={at('maxPoints')}
                onChange={(maxPoints) => {
                  set({ maxPoints });
                }}
              />
              <TextField
                label={t('field.weightPercent')}
                kind="number"
                value={row.weightPercent}
                problem={at('weightPercent')}
                onChange={(weightPercent) => {
                  set({ weightPercent });
                }}
              />
              <TextField
                label={t('field.criterionThreshold')}
                kind="number"
                value={row.passThreshold}
                problem={at('passThreshold')}
                onChange={(passThreshold) => {
                  set({ passThreshold });
                }}
              />
              <TextField
                label={t('field.evidenceRequired')}
                kind="area"
                rows={2}
                maxLength={2000}
                className="sm:col-span-2"
                value={row.evidenceRequired}
                problem={at('evidenceRequired')}
                onChange={(evidenceRequired) => {
                  set({ evidenceRequired });
                }}
              />
            </div>
          );
        }}
      />
      <ListProblem problem={problems.get('opportunity.evaluation.criteria')} />
    </>
  );
}
