'use client';

import { useTranslations } from 'next-intl';

import { NO_PROBLEMS as NO_ROW_PROBLEMS } from '@/features/expert-form/validate';
import { RowList } from '@/features/expert-form/row-list';

import { YesNoSelect } from './choice-controls';
import { ListProblem, NoticeField, TextField, type FormBinding } from './controls';
import { newCostItem } from './empty-draft';
import { rowFieldKey } from './validate';

/** The cost estimate's lines: label and amount required, a description, whether bidders compete. */
export function CostItemRows({ form }: { form: FormBinding }) {
  const t = useTranslations('consoleNoticeForm');
  const { problems } = form;
  return (
    <>
      <RowList
        rows={form.draft.costItems}
        onChange={(update) => {
          form.update((current) => ({ costItems: update(current.costItems) }));
        }}
        problems={NO_ROW_PROBLEMS}
        listProblem={undefined}
        create={newCostItem}
        labels={{
          add: t('row.add.costItem'),
          empty: t('row.empty.costItem'),
          row: (index) => t('row.label.costItem', { index }),
        }}
        renderRow={(row, set) => {
          const at = (field: string) => problems.get(rowFieldKey(row.key, field));
          return (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <TextField
                label={t('field.itemLabel')}
                required
                maxLength={300}
                className="sm:col-span-2"
                value={row.label}
                problem={at('label')}
                onChange={(label) => {
                  set({ label });
                }}
              />
              <TextField
                label={t('field.amount')}
                kind="number"
                required
                value={row.amount}
                problem={at('amount')}
                onChange={(amount) => {
                  set({ amount });
                }}
              />
              <NoticeField label={t('field.competitive')} problem={at('competitive')}>
                {(control) => (
                  <YesNoSelect
                    control={control}
                    value={row.competitive}
                    onChange={(competitive) => {
                      set({ competitive });
                    }}
                  />
                )}
              </NoticeField>
              <TextField
                label={t('field.itemDescription')}
                kind="area"
                rows={2}
                maxLength={2000}
                className="sm:col-span-2 lg:col-span-4"
                value={row.description}
                problem={at('description')}
                onChange={(description) => {
                  set({ description });
                }}
              />
            </div>
          );
        }}
      />
      <ListProblem problem={problems.get('opportunity.costEstimate.items')} />
    </>
  );
}
