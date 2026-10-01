'use client';

import { useQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';

import { SelectFilter } from '@/components/data/list-filters';
import { queryKeys } from '@/lib/api/query-keys';
import { useApi } from '@/lib/api/use-api';
import { useUpstreamLabel } from '@/lib/i18n/use-upstream-label';

/** The stored values change with each sync, not with each page view. */
const OPTIONS_STALE_MS = 10 * 60_000;

export interface UpstreamFilterValues {
  readonly noticeType: string | undefined;
  readonly procurementMethod: string | undefined;
}

/**
 * Notice type and procurement method filters (legacy notices view), offering the values
 * stored in the mirror, most used first. Until they load, a value already in the URL is
 * still shown and can be cleared.
 */
export function UpstreamFilters({
  values,
  onChange,
}: {
  values: UpstreamFilterValues;
  onChange: (patch: Partial<UpstreamFilterValues>) => void;
}) {
  const t = useTranslations('consoleLayout.content.notices');
  const api = useApi();
  const typeLabel = useUpstreamLabel('noticeType');
  const methodLabel = useUpstreamLabel('procurementMethod');
  const query = useQuery({
    queryKey: [...queryKeys.notices.all, 'options'],
    queryFn: ({ signal }) => api.console.notices.options({ signal }),
    staleTime: OPTIONS_STALE_MS,
  });
  const withCurrent = (values: readonly string[], current: string | undefined) =>
    current === undefined || values.includes(current) ? values : [current, ...values];
  const types = withCurrent(
    (query.data?.noticeTypes ?? []).map((option) => option.value),
    values.noticeType,
  );
  const methodNames = new Map(
    (query.data?.procurementMethods ?? []).map((option) => [option.value, option.label]),
  );
  const methods = withCurrent([...methodNames.keys()], values.procurementMethod);

  return (
    <>
      <SelectFilter
        label={t('noticeType')}
        value={values.noticeType}
        options={types.map((value) => ({ value, label: typeLabel(value) }))}
        onChange={(noticeType) => {
          onChange({ noticeType });
        }}
      />
      <SelectFilter
        label={t('method')}
        value={values.procurementMethod}
        options={methods.map((value) => ({
          value,
          label: `${methodLabel(value, methodNames.get(value))} (${value})`,
        }))}
        onChange={(procurementMethod) => {
          onChange({ procurementMethod });
        }}
      />
    </>
  );
}
