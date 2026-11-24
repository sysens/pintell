'use client';

import type { SyncActionInput } from '@pintell/api-client';
import { INGESTED_SOURCES, type IngestedSource } from '@pintell/contracts';
import { RefreshCwIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';

import {
  type ConfirmableMutation,
  ConfirmActionButton,
} from '@/components/feedback/confirm-action-button';

import { ADB_MAX_PAGES, syncBody, type SyncForm as SyncFormState } from './action-bodies';
import { ActionGroup, CheckOption, ChoiceField, FieldRow, TextField } from './fields';

const EMPTY: SyncFormState = {
  source: 'worldbank',
  pages: '',
  country: '',
  methodCode: '',
  rows: '',
  refreshProfiles: false,
};

/**
 * One source's sync now (legacy `SystemPage` trigger): a page cap, and for the World
 * Bank a country, a method code and rows per page; ADB and EBRD can re-read every open
 * profile page after a change to how profiles are read, while AIIB reads one static register.
 */
export function SyncForm({ mutation }: { mutation: ConfirmableMutation<SyncActionInput> }) {
  const t = useTranslations('consoleIngestion.actions.sync');
  const tSource = useTranslations('enums.sourceShort');
  const [form, setForm] = useState<SyncFormState>(EMPTY);
  const result = syncBody(form);
  const invalid = result.ok ? null : result.field;
  const source = tSource(form.source);
  const supportsProfileRefresh = form.source === 'adb' || form.source === 'ebrd';
  const set = (patch: Partial<SyncFormState>) => {
    setForm((current) => ({ ...current, ...patch }));
  };
  const narrowed = [form.country, form.methodCode].map((part) => part.trim()).filter(Boolean);

  return (
    <ActionGroup heading={t('heading')} description={t('description')}>
      <FieldRow>
        <ChoiceField
          label={t('source')}
          value={form.source}
          options={INGESTED_SOURCES.map((value: IngestedSource) => ({
            value,
            label: tSource(value),
          }))}
          onChange={(next) => {
            set({ source: next });
          }}
        />
        {form.source === 'ebrd' || form.source === 'aiib' ? null : (
          <TextField
            numeric
            label={t('pages')}
            value={form.pages}
            placeholder={t('default')}
            hint={form.source === 'adb' ? t('pagesHintAdb', { max: ADB_MAX_PAGES }) : undefined}
            error={invalid === 'pages' ? t('invalidCount') : null}
            onChange={(pages) => {
              set({ pages });
            }}
          />
        )}
        {form.source === 'worldbank' ? (
          <>
            <TextField
              label={t('country')}
              value={form.country}
              placeholder={t('countryPlaceholder')}
              error={invalid === 'country' ? t('invalidText') : null}
              onChange={(country) => {
                set({ country });
              }}
            />
            <TextField
              mono
              label={t('methodCode')}
              value={form.methodCode}
              placeholder={t('methodCodePlaceholder')}
              error={invalid === 'methodCode' ? t('invalidMethod') : null}
              onChange={(methodCode) => {
                set({ methodCode });
              }}
            />
            <TextField
              numeric
              label={t('rows')}
              value={form.rows}
              placeholder={t('default')}
              error={invalid === 'rows' ? t('invalidRows') : null}
              onChange={(rows) => {
                set({ rows });
              }}
            />
          </>
        ) : null}
      </FieldRow>
      {form.source === 'worldbank' ? (
        <p className="text-muted-foreground text-xs">{t('narrowHint')}</p>
      ) : supportsProfileRefresh ? (
        <CheckOption
          checked={form.refreshProfiles}
          onChange={(refreshProfiles) => {
            set({ refreshProfiles });
          }}
        >
          {t('refreshProfiles')}
        </CheckOption>
      ) : null}
      <div>
        <ConfirmActionButton
          mutation={mutation}
          variables={result.ok ? result.body : { source: form.source }}
          disabled={!result.ok}
          icon={<RefreshCwIcon aria-hidden="true" />}
          label={t('button', { source })}
          title={t('confirmTitle', { source })}
          description={
            form.refreshProfiles && supportsProfileRefresh
              ? t('confirmBodyRefresh', { source })
              : narrowed.length > 0
                ? t('confirmBodyNarrowed', { source, filters: narrowed.join(', ') })
                : t('confirmBody', { source })
          }
        />
      </div>
    </ActionGroup>
  );
}
