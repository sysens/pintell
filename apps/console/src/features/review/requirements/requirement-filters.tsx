'use client';

import {
  APPLIES_TO,
  EXTRACTION_LAYERS,
  GROUNDING_STATES,
  IMPORTANCE_LEVELS,
  REVIEW_STATUSES,
} from '@pintell/contracts';
import { FilterChips, Label, type FilterChip } from '@pintell/ui';
import { useTranslations } from 'next-intl';
import { useCallback, useId } from 'react';

import { FilterBar, SearchFilter, SelectFilter } from '@/components/data/list-filters';
import { joinList } from '@/lib/url-state/list-params';

import { KeyCombobox } from '../shared/key-combobox';
import { MultiSelectFilter } from '../shared/multi-select-filter';
import { useRequirementVocabulary } from '../shared/use-requirement-keys';
import {
  AUDIT_PARAMS,
  MANDATORY_VALUES,
  NO_AUDIT_FILTERS,
  hasAuditFilters,
  type AuditParams,
  type SetAuditParams,
} from './audit-params';
import { NoticePicker } from './notice-picker';

/**
 * Filters of the audit. The quote check comes first: a quote not found in its source is the
 * reason to open this screen. The tender is chosen among tenders that have requirements;
 * the document filter arrives from links on other screens and shows as a removable chip.
 */
export function RequirementFilters({
  params,
  setParams,
}: {
  params: AuditParams;
  setParams: SetAuditParams;
}) {
  const t = useTranslations('consoleReview.requirements.filter');
  const tEnums = useTranslations('enums');
  const tList = useTranslations('consoleLayout.list');
  const keyId = useId();
  const noticeId = useId();
  const vocabulary = useRequirementVocabulary();
  const onSearch = useCallback(
    (q: string | undefined) => {
      setParams({ q }, { history: 'replace' });
    },
    [setParams],
  );

  const chips: FilterChip[] = [];
  if (params.documentId !== undefined) {
    chips.push({ id: 'documentId', group: t('document'), label: params.documentId });
  }

  return (
    <div className="flex flex-col gap-3">
      <FilterBar
        active={hasAuditFilters(params)}
        onClear={() => {
          setParams(NO_AUDIT_FILTERS);
        }}
      >
        <MultiSelectFilter
          label={t('grounding')}
          options={GROUNDING_STATES.map((value) => ({
            value,
            label: tEnums(`grounding.${value}`),
          }))}
          selected={AUDIT_PARAMS.grounding.split(params.grounding)}
          onChange={(values) => {
            setParams({ grounding: joinList(values) });
          }}
        />
        <MultiSelectFilter
          label={t('reviewStatus')}
          options={REVIEW_STATUSES.map((value) => ({
            value,
            label: tEnums(`reviewStatus.${value}`),
          }))}
          selected={AUDIT_PARAMS.reviewStatus.split(params.reviewStatus)}
          onChange={(values) => {
            setParams({ reviewStatus: joinList(values) });
          }}
        />
        <MultiSelectFilter
          label={t('importance')}
          options={IMPORTANCE_LEVELS.map((value) => ({
            value,
            label: tEnums(`importance.${value}`),
          }))}
          selected={AUDIT_PARAMS.importance.split(params.importance)}
          onChange={(values) => {
            setParams({ importance: joinList(values) });
          }}
        />
        <MultiSelectFilter
          label={t('layer')}
          options={EXTRACTION_LAYERS.map((value) => ({
            value,
            label: `${value} · ${tEnums(`extractionLayer.${value}`)}`,
          }))}
          selected={AUDIT_PARAMS.layer.split(params.layer)}
          onChange={(values) => {
            setParams({ layer: joinList(values) });
          }}
        />
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={keyId} className="text-xs">
            {t('key')}
          </Label>
          <KeyCombobox
            id={keyId}
            keys={vocabulary.data?.items ?? []}
            value={params.key}
            placeholder={tList('all')}
            allowAny
            onChange={(key) => {
              setParams({ key });
            }}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={noticeId} className="text-xs">
            {t('notice')}
          </Label>
          <NoticePicker
            id={noticeId}
            value={params.noticeId}
            placeholder={tList('all')}
            onChange={(notice) => {
              setParams({ noticeId: notice });
            }}
          />
        </div>
        <SelectFilter
          label={t('mandatory')}
          value={params.mandatory}
          options={MANDATORY_VALUES.map((value) => ({
            value,
            label: t(`mandatoryValue.${value}`),
          }))}
          onChange={(mandatory) => {
            setParams({ mandatory });
          }}
        />
        <MultiSelectFilter
          label={t('appliesTo')}
          options={APPLIES_TO.map((value) => ({ value, label: tEnums(`appliesTo.${value}`) }))}
          selected={AUDIT_PARAMS.appliesTo.split(params.appliesTo)}
          onChange={(values) => {
            setParams({ appliesTo: joinList(values) });
          }}
        />
        <SearchFilter
          label={t('search')}
          placeholder={t('searchPlaceholder')}
          value={params.q}
          onChange={onSearch}
        />
      </FilterBar>
      <FilterChips
        chips={chips}
        label={t('active')}
        removeLabel={t('remove')}
        onRemove={(id) => {
          if (id === 'documentId') {
            setParams({ documentId: undefined });
          }
        }}
      />
    </div>
  );
}
