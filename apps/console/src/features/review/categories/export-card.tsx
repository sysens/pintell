'use client';

import type { CategoryExportParams } from '@pintell/api-client';
import { CATEGORY_SOURCES, TENDER_CATEGORIES } from '@pintell/contracts';
import {
  Alert,
  AlertDescription,
  Button,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@pintell/ui';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { DownloadIcon, LoaderCircleIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState, type ComponentProps } from 'react';

import { SectionCard } from '@/components/data/section-card';
import { useFeedback } from '@/components/feedback/use-feedback';
import { queryKeys } from '@/lib/api/query-keys';
import { useApi } from '@/lib/api/use-api';
import { useFormat } from '@/lib/format/use-format';

import { LabelledField } from '../shared/labelled-field';
import { MultiSelectFilter } from '../shared/multi-select-filter';
import { categoryExportCsv } from './category-csv';
import {
  INITIAL_EXPORT,
  MAX_EXPORT_ROWS,
  downloadText,
  exportFileName,
  toExportQuery,
  withText,
  type ExportDelimiter,
  type ExportErrors,
  type ExportField,
  type ExportFormValues,
} from './export-form';

type InputKind = Pick<ComponentProps<'input'>, 'type' | 'inputMode' | 'min' | 'max' | 'step'>;

interface ExportRequest {
  query: CategoryExportParams;
  delimiter: ExportDelimiter;
}

/** Notices out as a spreadsheet: filters checked by the contract, CSV built in the browser. */
export function ExportCard() {
  const t = useTranslations('consoleReview.categories.export');
  const tEnums = useTranslations('enums');
  const api = useApi();
  const queryClient = useQueryClient();
  const format = useFormat();
  const { failed } = useFeedback();
  const [values, setValues] = useState<ExportFormValues>(INITIAL_EXPORT);
  const [errors, setErrors] = useState<ExportErrors>({});
  const [outcome, setOutcome] = useState<{ exported: number; total: number } | null>(null);
  const max = format.number(MAX_EXPORT_ROWS);
  const exportRows = useMutation({
    // Always read afresh: an export taken right after an import must show the import.
    mutationFn: ({ query }: ExportRequest) =>
      queryClient.query({
        queryKey: queryKeys.categoryExport(query),
        queryFn: ({ signal }) => api.console.categories.export(query, { signal }),
        staleTime: 0,
      }),
    onSuccess: (response, { delimiter }) => {
      if (response.items.length > 0) {
        downloadText(
          categoryExportCsv(response.items, delimiter),
          exportFileName(new Date()),
          'text/csv;charset=utf-8',
        );
      }
      setOutcome({ exported: response.items.length, total: response.total });
    },
    onError: failed,
  });
  const update = (patch: Partial<ExportFormValues>) => {
    setValues((current) => ({ ...current, ...patch }));
  };
  const errorText = (field: ExportField): string | undefined => {
    const issue = errors[field];
    return issue === undefined ? undefined : t(`error.${issue}`, { max });
  };
  const input = (field: ExportField, label: string, props: InputKind, hint?: string) => (
    <LabelledField label={label} hint={hint} error={errorText(field)}>
      {({ id, describedBy }) => (
        <Input
          id={id}
          {...props}
          value={values[field]}
          aria-invalid={errors[field] !== undefined}
          aria-describedby={describedBy}
          className="h-8"
          onChange={(event) => {
            const text = event.target.value;
            setValues((current) => withText(current, field, text));
          }}
        />
      )}
    </LabelledField>
  );

  return (
    <SectionCard title={t('title')} description={t('description')}>
      <form
        noValidate
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          const result = toExportQuery(values);
          if (!result.ok) {
            setErrors(result.errors);
            return;
          }
          setErrors({});
          setOutcome(null);
          exportRows.mutate({ query: result.query, delimiter: values.delimiter });
        }}
      >
        <div className="flex flex-wrap gap-3">
          <MultiSelectFilter
            label={t('category')}
            options={TENDER_CATEGORIES.map((value) => ({
              value,
              label: tEnums(`category.${value}`),
            }))}
            selected={values.categories}
            onChange={(categories) => {
              update({ categories });
            }}
          />
          <MultiSelectFilter
            label={t('source')}
            options={CATEGORY_SOURCES.map((value) => ({
              value,
              label: tEnums(`categorySource.${value}`),
            }))}
            selected={values.sources}
            onChange={(sources) => {
              update({ sources });
            }}
          />
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          {input(
            'maxConfidence',
            t('maxConfidence'),
            { type: 'number', inputMode: 'decimal', min: 0, max: 1, step: 0.05 },
            t('maxConfidenceHint'),
          )}
          {input(
            'limit',
            t('limit'),
            { type: 'number', inputMode: 'numeric', min: 1, max: MAX_EXPORT_ROWS, step: 1 },
            t('limitHint', { max }),
          )}
          {input('publishedFrom', t('publishedFrom'), { type: 'date' })}
          {input('publishedTo', t('publishedTo'), { type: 'date' })}
        </div>
        <LabelledField label={t('delimiter')} error={undefined}>
          {({ id }) => (
            <Select
              value={values.delimiter}
              onValueChange={(next) => {
                update({ delimiter: next === ';' ? ';' : ',' });
              }}
            >
              <SelectTrigger id={id} size="sm" className="w-full sm:w-80">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value=",">{t('comma')}</SelectItem>
                <SelectItem value=";">{t('semicolon')}</SelectItem>
              </SelectContent>
            </Select>
          )}
        </LabelledField>
        <div>
          <Button type="submit" size="sm" disabled={exportRows.isPending}>
            {exportRows.isPending ? (
              <LoaderCircleIcon aria-hidden="true" className="animate-spin" />
            ) : (
              <DownloadIcon aria-hidden="true" />
            )}
            {exportRows.isPending ? t('working') : t('submit')}
          </Button>
        </div>
        {outcome === null ? null : (
          <Alert variant={outcome.total > outcome.exported ? 'warning' : 'info'}>
            <AlertDescription>
              {outcome.exported === 0 ? t('none') : t('done', { count: outcome.exported })}
              {outcome.total > outcome.exported && outcome.exported > 0
                ? ` ${t('cut', { total: format.number(outcome.total) })}`
                : null}
            </AlertDescription>
          </Alert>
        )}
      </form>
    </SectionCard>
  );
}
