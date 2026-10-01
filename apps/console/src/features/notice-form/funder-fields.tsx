'use client';

import { isNumberedSource, NOTICE_SOURCES, noticeIdForBankNumber } from '@pintell/contracts';
import { useTranslations } from 'next-intl';

import { EnumSelect } from './choice-controls';
import { bindText, NoticeField, TextField, type FormBinding } from './controls';

/**
 * How the bank number field behaves: typed when adding; shown read-only once saved (the
 * id was built from it, and the funder with it); absent for a saved notice without one.
 */
export type BankNumberMode = 'editable' | 'locked' | 'hidden';

/**
 * The funder: a synced bank, or `other` named by the funder name. A synced bank's own
 * notice number gives the notice the id that bank's sync writes; its preview is shown.
 */
export function FunderFields({
  form,
  bankNumber,
}: {
  form: FormBinding;
  bankNumber: BankNumberMode;
}) {
  const t = useTranslations('consoleNoticeForm');
  const tSource = useTranslations('enums.source');
  const { draft, patch, problems } = form;
  const locked = bankNumber === 'locked';
  const typed = draft.bankNoticeNumber.trim();
  const preview =
    isNumberedSource(draft.source) && typed !== ''
      ? noticeIdForBankNumber(draft.source, typed)
      : null;

  return (
    <>
      <NoticeField
        label={t('field.source')}
        hint={locked ? t('hint.sourceFixed') : undefined}
        problem={problems.get('source')}
      >
        {(control) => (
          <EnumSelect
            control={control}
            value={draft.source}
            disabled={locked}
            options={NOTICE_SOURCES.map((value) => ({ value, label: tSource(value) }))}
            onChange={(source) => {
              patch({ source });
            }}
          />
        )}
      </NoticeField>
      {draft.source === 'other' ? (
        <TextField
          label={t('field.funderName')}
          hint={t('hint.funderName')}
          maxLength={200}
          {...bindText(form, 'funderName')}
        />
      ) : null}
      {isNumberedSource(draft.source) && bankNumber !== 'hidden' ? (
        <TextField
          label={t('field.bankNoticeNumber')}
          mono
          maxLength={64}
          disabled={locked}
          hint={
            locked
              ? t('hint.bankNumberFixed')
              : preview === null
                ? t('hint.bankNoticeNumber')
                : t('hint.bankIdPreview', { id: preview })
          }
          {...bindText(form, 'bankNoticeNumber')}
        />
      ) : null}
    </>
  );
}
