'use client';

import { Button, Progress } from '@pintell/ui';
import { UploadIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { type SyntheticEvent, useEffect, useId, useRef, useState } from 'react';

import { FileField } from '@/components/common/file-field';
import { useRouter } from '@/i18n/navigation';
import { useApiClient, useApiErrorMessage } from '@/lib/api/browser';
import {
  MAX_SEARCH_MB,
  runSearchUpload,
  SEARCH_ACCEPT,
  type SearchUploadFailure,
  type SearchUploadState,
} from '@/lib/experts/search-upload';
import { routes } from '@/lib/routes';
import { putWithProgress } from '@/lib/uploads/put-with-progress';

/**
 * Uploads one tender document and opens its search. The file goes straight
 * to storage; once the API has verified it the member is taken to the
 * search's page, where the reading is watched. A problem with the file is
 * reported before any request is made.
 */
export function SearchUploadForm() {
  const t = useTranslations('webExperts.search.upload');
  const describe = useApiErrorMessage();
  const api = useApiClient();
  const router = useRouter();
  const fieldId = useId();
  const [file, setFile] = useState<File | null>(null);
  const [missing, setMissing] = useState(false);
  const [state, setState] = useState<SearchUploadState>({ phase: 'idle' });
  const abort = useRef<AbortController | null>(null);
  useEffect(
    () => () => {
      abort.current?.abort();
    },
    [],
  );
  const busy = state.phase !== 'idle' && state.phase !== 'failed';

  const failureText = (failure: SearchUploadFailure): string => {
    switch (failure.kind) {
      case 'file':
        return failure.problem === 'too_large'
          ? t('problem.too_large', { max: MAX_SEARCH_MB })
          : t(`problem.${failure.problem}`);
      case 'transfer':
        return t('problem.transfer');
      case 'request':
        return describe(failure.error);
    }
  };

  const submit = (event: SyntheticEvent<HTMLFormElement>): void => {
    event.preventDefault();
    if (file === null) {
      setMissing(true);
      return;
    }
    setMissing(false);
    const controller = new AbortController();
    abort.current = controller;
    void runSearchUpload(
      file,
      {
        create: (body, signal) => api.organization.expertSearches.create(body, { signal }),
        put: putWithProgress,
        complete: (searchId, signal) =>
          api.organization.expertSearches.complete(searchId, { signal }),
      },
      setState,
      controller.signal,
    ).then((searchId) => {
      if (searchId !== null) {
        router.push(routes.expertSearch(searchId));
      }
    });
  };

  const progress =
    state.phase === 'preparing'
      ? t('preparing')
      : state.phase === 'uploading'
        ? t('uploading', { percent: state.percent })
        : state.phase === 'completing'
          ? t('completing')
          : state.phase === 'done'
            ? t('opening')
            : null;

  return (
    <form onSubmit={submit} noValidate aria-label={t('title')} className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <label htmlFor={fieldId} className="text-foreground text-sm font-medium">
          {t('file')}
        </label>
        <FileField
          id={fieldId}
          accept={SEARCH_ACCEPT}
          file={file}
          disabled={busy}
          invalid={missing}
          describedBy={`${fieldId}-hint`}
          onFile={(chosen) => {
            setFile(chosen);
            setMissing(false);
          }}
        />
        <p id={`${fieldId}-hint`} className="text-muted-foreground text-xs">
          {t('hint', { max: MAX_SEARCH_MB })}
        </p>
        {missing ? (
          <p role="alert" className="text-destructive-foreground text-xs">
            {t('problem.missing')}
          </p>
        ) : null}
      </div>
      <div role="status" aria-live="polite" className="flex flex-col gap-1.5 empty:hidden">
        {progress === null ? null : <p className="text-muted-foreground text-xs">{progress}</p>}
        {state.phase === 'uploading' ? (
          <Progress value={state.percent} aria-label={progress ?? undefined} />
        ) : null}
      </div>
      {state.phase === 'failed' ? (
        <p role="alert" className="text-destructive-foreground text-xs">
          {failureText(state.failure)}
        </p>
      ) : null}
      <div>
        <Button type="submit" size="sm" disabled={busy}>
          <UploadIcon aria-hidden="true" />
          {t('submit')}
        </Button>
      </div>
    </form>
  );
}
