'use client';

import { EXPERT_ORIGINS } from '@pintell/contracts';
import { useTranslations } from 'next-intl';

import { SectionCard } from '@/components/data/section-card';
import { OptionalSelect } from '@/features/expert-form/form-field';
import { RowList } from '@/features/expert-form/row-list';
import { NO_PROBLEMS as NO_ROW_PROBLEMS } from '@/features/expert-form/validate';

import { CheckField } from './choice-controls';
import { ListProblem, NoticeField, TextField, type FormBinding } from './controls';
import { newPosition } from './empty-draft';
import { rowFieldKey } from './validate';

/**
 * "Asosiy ekspertlar": the key positions the funder's form lists — title and number
 * required, the input in person-months or as printed, origin, team leader, place and the
 * minimum qualifications.
 */
export function PositionsSection({ form }: { form: FormBinding }) {
  const t = useTranslations('consoleNoticeForm');
  const tOrigin = useTranslations('enums.expertOrigin');
  const { problems } = form;
  return (
    <SectionCard title={t('section.positions')}>
      <RowList
        rows={form.draft.positions}
        onChange={(update) => {
          form.update((current) => ({ positions: update(current.positions) }));
        }}
        problems={NO_ROW_PROBLEMS}
        listProblem={undefined}
        create={newPosition}
        labels={{
          add: t('row.add.position'),
          empty: t('row.empty.position'),
          row: (index) => t('row.label.position', { index }),
        }}
        renderRow={(row, set) => {
          const at = (field: string) => problems.get(rowFieldKey(row.key, field));
          return (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <TextField
                label={t('field.positionTitle')}
                required
                maxLength={300}
                className="sm:col-span-2"
                value={row.title}
                problem={at('title')}
                onChange={(title) => {
                  set({ title });
                }}
              />
              <TextField
                label={t('field.count')}
                kind="number"
                required
                value={row.count}
                problem={at('count')}
                onChange={(count) => {
                  set({ count });
                }}
              />
              <NoticeField label={t('field.origin')} problem={at('origin')}>
                {(control) => (
                  <OptionalSelect
                    control={control}
                    value={row.origin}
                    options={EXPERT_ORIGINS.map((origin) => ({
                      value: origin,
                      label: tOrigin(origin),
                    }))}
                    onChange={(origin) => {
                      set({ origin });
                    }}
                  />
                )}
              </NoticeField>
              <TextField
                label={t('field.personMonths')}
                kind="number"
                value={row.personMonths}
                problem={at('personMonths')}
                onChange={(personMonths) => {
                  set({ personMonths });
                }}
              />
              <TextField
                label={t('field.inputs')}
                hint={t('hint.inputs')}
                maxLength={100}
                value={row.inputs}
                problem={at('inputs')}
                onChange={(inputs) => {
                  set({ inputs });
                }}
              />
              <TextField
                label={t('field.placeOfAssignment')}
                maxLength={300}
                value={row.placeOfAssignment}
                problem={at('placeOfAssignment')}
                onChange={(placeOfAssignment) => {
                  set({ placeOfAssignment });
                }}
              />
              <CheckField
                label={t('field.isTeamLeader')}
                checked={row.isTeamLeader}
                className="self-end pb-2"
                onChange={(isTeamLeader) => {
                  set({ isTeamLeader });
                }}
              />
              <TextField
                label={t('field.minimumQualifications')}
                kind="area"
                rows={3}
                maxLength={4000}
                className="sm:col-span-2 lg:col-span-4"
                value={row.minimumQualifications}
                problem={at('minimumQualifications')}
                onChange={(minimumQualifications) => {
                  set({ minimumQualifications });
                }}
              />
            </div>
          );
        }}
      />
      <ListProblem problem={problems.get('opportunity.positions')} />
    </SectionCard>
  );
}
