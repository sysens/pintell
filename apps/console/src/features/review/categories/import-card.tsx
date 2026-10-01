'use client';

import type { CategoryImportBody, CategoryImportResult } from '@pintell/contracts';
import { Alert, AlertDescription, Button, Input } from '@pintell/ui';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { LoaderCircleIcon, RotateCcwIcon, UploadIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useRef, useState } from 'react';

import { SectionCard } from '@/components/data/section-card';
import { ConfirmActionButton } from '@/components/feedback/confirm-action-button';
import { useFeedback } from '@/components/feedback/use-feedback';
import { queryKeys } from '@/lib/api/query-keys';
import { useApi } from '@/lib/api/use-api';
import { useFormat } from '@/lib/format/use-format';

import { LabelledField } from '../shared/labelled-field';
import {
  MAX_IMPORT_ROWS,
  parseCategoryImport,
  type ImportFileIssue,
  type ImportPreview,
} from './category-csv';
import { ImportPreviewTable } from './import-preview';
import { ImportResult } from './import-result';

/** A full 5,000-row export with long rationales stays well under this. */
const MAX_FILE_MB = 10;

type FileState =
  | { kind: 'none' }
  | { kind: 'reading' }
  | { kind: 'refused'; reason: 'tooLarge' | 'unreadable' }
  | { kind: 'read'; preview: ImportPreview };

function useIssueText(): (issue: ImportFileIssue) => string {
  const t = useTranslations('consoleReview.categories.import.issue');
  const format = useFormat();
  return (issue) => {
    switch (issue.code) {
      case 'empty':
        return t('empty');
      case 'malformed':
        return t('malformed', { line: String(issue.line) });
      case 'missingColumns':
        return t('missingColumns', { columns: issue.columns.join(', ') });
      case 'noRows':
        return t('noRows');
      case 'tooManyRows':
        return t('tooManyRows', {
          count: format.number(issue.count),
          limit: format.number(MAX_IMPORT_ROWS),
        });
    }
  };
}

/**
 * Corrected categories back in. The file is read and every row checked here; the import is
 * one request and only possible when no row is invalid or duplicated (all or nothing).
 */
export function ImportCard() {
  const t = useTranslations('consoleReview.categories.import');
  const api = useApi();
  const queryClient = useQueryClient();
  const format = useFormat();
  const { failed, succeeded } = useFeedback();
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<FileState>({ kind: 'none' });
  const [outcome, setOutcome] = useState<{ result: CategoryImportResult; lines: number[] } | null>(
    null,
  );
  const size = t('size', { value: format.number(MAX_FILE_MB) });
  const issueText = useIssueText();
  const preview = file.kind === 'read' && file.preview.ok ? file.preview : null;
  const importRows = useMutation({
    mutationFn: (body: CategoryImportBody) => api.console.categories.import(body),
    onSuccess: (result) => {
      setOutcome({ result, lines: preview?.rows.map((row) => row.line) ?? [] });
      void queryClient.invalidateQueries({ queryKey: queryKeys.notices.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.explorer.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.overview });
      succeeded(t('done'));
    },
    onError: failed,
  });

  const choose = async (selected: File | undefined) => {
    setOutcome(null);
    importRows.reset();
    if (selected === undefined) {
      setFile({ kind: 'none' });
      return;
    }
    if (selected.size > MAX_FILE_MB * 1024 * 1024) {
      setFile({ kind: 'refused', reason: 'tooLarge' });
      return;
    }
    setFile({ kind: 'reading' });
    try {
      const text = await selected.text();
      setFile({ kind: 'read', preview: parseCategoryImport(text) });
    } catch {
      setFile({ kind: 'refused', reason: 'unreadable' });
    }
  };

  const reset = () => {
    if (input.current !== null) {
      input.current.value = '';
    }
    setOutcome(null);
    importRows.reset();
    setFile({ kind: 'none' });
  };

  const rowCount = preview?.rows.length ?? 0;
  return (
    <SectionCard
      title={t('title')}
      description={t('description')}
      contentClassName="flex flex-col gap-4"
    >
      <LabelledField label={t('file')} hint={t('fileHint', { size })} error={undefined}>
        {({ id, describedBy }) => (
          <Input
            ref={input}
            id={id}
            type="file"
            accept=".csv,text/csv"
            aria-describedby={describedBy}
            disabled={file.kind === 'reading' || importRows.isPending}
            className="max-w-md"
            onChange={(event) => {
              void choose(event.target.files?.[0]);
            }}
          />
        )}
      </LabelledField>
      {file.kind === 'reading' ? (
        <p role="status" className="text-muted-foreground flex items-center gap-2 text-sm">
          <LoaderCircleIcon aria-hidden="true" className="size-4 animate-spin" />
          {t('reading')}
        </p>
      ) : null}
      {file.kind === 'refused' ? (
        <Alert variant="destructive" role="alert">
          <AlertDescription>
            {file.reason === 'tooLarge' ? t('issue.tooLarge', { size }) : t('issue.unreadable')}
          </AlertDescription>
        </Alert>
      ) : null}
      {file.kind === 'read' && !file.preview.ok ? (
        <Alert variant="destructive" role="alert">
          <AlertDescription>{issueText(file.preview.issue)}</AlertDescription>
        </Alert>
      ) : null}
      {preview === null ? null : (
        <>
          <ImportPreviewTable
            rows={preview.rows}
            valid={preview.valid}
            invalid={preview.invalid}
            duplicates={preview.duplicates}
            format={format}
          />
          {preview.body === null ? (
            <Alert variant="destructive" role="alert">
              <AlertDescription>{t('blocked')}</AlertDescription>
            </Alert>
          ) : null}
        </>
      )}
      {outcome === null ? null : (
        <ImportResult result={outcome.result} lines={outcome.lines} format={format} />
      )}
      <div className="flex flex-wrap gap-2">
        {preview === null || outcome !== null ? null : (
          <ConfirmActionButton
            mutation={importRows}
            variables={preview.body ?? { rows: [] }}
            disabled={preview.body === null}
            variant="default"
            icon={<UploadIcon aria-hidden="true" />}
            label={t('submit', { count: rowCount })}
            title={t('confirmTitle', { count: rowCount })}
            description={t('confirmBody')}
          />
        )}
        {file.kind === 'none' ? null : (
          <Button variant="outline" size="sm" onClick={reset} disabled={importRows.isPending}>
            <RotateCcwIcon aria-hidden="true" />
            {t('reset')}
          </Button>
        )}
      </div>
    </SectionCard>
  );
}
