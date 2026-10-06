'use client';

import { EVIDENCE_TYPES, type EvidenceDocument, type EvidenceType } from '@pintell/contracts';
import { Button, Input, Progress } from '@pintell/ui';
import { UploadIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { type SyntheticEvent, useEffect, useRef, useState } from 'react';

import { NativeSelect } from '@/components/market/native-select';
import { useApiClient, useApiErrorMessage } from '@/lib/api/browser';
import { EVIDENCE_ACCEPT, MAX_EVIDENCE_MB } from '@/lib/profile/evidence';
import {
  type EvidenceUploadFailure,
  type EvidenceUploadState,
  runEvidenceUpload,
} from '@/lib/profile/evidence-upload';
import { putWithProgress } from '@/lib/uploads/put-with-progress';

function isEvidenceType(value: string): value is EvidenceType {
  return EVIDENCE_TYPES.some((type) => type === value);
}

const labelClass = 'text-foreground text-sm font-medium';

/**
 * Uploads one evidence document: its type, an optional label and issue date,
 * and the file, which goes straight to storage; the document is listed once
 * the API has verified the upload. A problem with the file is reported before
 * any request is made.
 */
export function EvidenceUploadForm({
  onUploaded,
  onCancel,
}: {
  onUploaded: (document: EvidenceDocument) => void;
  onCancel: () => void;
}) {
  const t = useTranslations('webProfile.evidence');
  const types = useTranslations('enums.vocab.evidence_types');
  const describe = useApiErrorMessage();
  const api = useApiClient();
  const [type, setType] = useState('');
  const [label, setLabel] = useState('');
  const [issuedOn, setIssuedOn] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [missing, setMissing] = useState<'type' | 'file' | null>(null);
  const [state, setState] = useState<EvidenceUploadState>({ phase: 'idle' });
  const abort = useRef<AbortController | null>(null);
  useEffect(
    () => () => {
      abort.current?.abort();
    },
    [],
  );
  const busy =
    state.phase === 'preparing' || state.phase === 'uploading' || state.phase === 'completing';

  const failureText = (failure: EvidenceUploadFailure): string => {
    switch (failure.kind) {
      case 'file':
        return failure.problem === 'too_large'
          ? t('problem.too_large', { max: MAX_EVIDENCE_MB })
          : t(`problem.${failure.problem}`);
      case 'transfer':
        return t('problem.transfer');
      case 'request':
        return describe(failure.error);
    }
  };

  const submit = (event: SyntheticEvent<HTMLFormElement>): void => {
    event.preventDefault();
    if (!isEvidenceType(type)) {
      setMissing('type');
      return;
    }
    if (file === null) {
      setMissing('file');
      return;
    }
    setMissing(null);
    const controller = new AbortController();
    abort.current = controller;
    void runEvidenceUpload(
      { file, evidenceType: type, label, issuedOn },
      {
        create: (body, signal) => api.organization.evidence.create(body, { signal }),
        put: putWithProgress,
        complete: (documentId, signal) =>
          api.organization.evidence.complete(documentId, { signal }),
      },
      setState,
      controller.signal,
    ).then((document) => {
      if (document !== null) {
        onUploaded(document);
      }
    });
  };

  const progress =
    state.phase === 'preparing'
      ? t('progress.preparing')
      : state.phase === 'uploading'
        ? t('progress.uploading', { percent: state.percent })
        : state.phase === 'completing'
          ? t('progress.completing')
          : null;

  return (
    <form
      onSubmit={submit}
      noValidate
      aria-label={t('add')}
      className="bg-muted/30 flex flex-col gap-3 rounded-md border p-3 sm:p-4"
    >
      <fieldset disabled={busy} className="grid gap-3 @lg:grid-cols-2">
        <div className="flex flex-col gap-1">
          <label htmlFor="evidence-type" className={labelClass}>
            {t('form.type')}
          </label>
          <NativeSelect
            id="evidence-type"
            wrapperClassName="w-full"
            value={type}
            aria-invalid={missing === 'type'}
            onChange={(event) => {
              setType(event.target.value);
            }}
          >
            <option value="">{t('form.typePlaceholder')}</option>
            {EVIDENCE_TYPES.map((code) => (
              <option key={code} value={code}>
                {types(code)}
              </option>
            ))}
          </NativeSelect>
          {missing === 'type' ? (
            <p className="text-destructive-foreground text-xs">{t('problem.type')}</p>
          ) : null}
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor="evidence-label" className={labelClass}>
            {t('form.label')}
          </label>
          <Input
            id="evidence-label"
            value={label}
            maxLength={200}
            placeholder={t('form.labelPlaceholder')}
            onChange={(event) => {
              setLabel(event.target.value);
            }}
          />
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor="evidence-issued" className={labelClass}>
            {t('form.issuedOn')}
          </label>
          <Input
            id="evidence-issued"
            type="date"
            value={issuedOn}
            onChange={(event) => {
              setIssuedOn(event.target.value);
            }}
          />
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor="evidence-file" className={labelClass}>
            {t('form.file')}
          </label>
          <Input
            id="evidence-file"
            type="file"
            accept={EVIDENCE_ACCEPT}
            aria-invalid={missing === 'file'}
            aria-describedby="evidence-file-hint"
            onChange={(event) => {
              setFile(event.target.files?.[0] ?? null);
            }}
          />
          <p id="evidence-file-hint" className="text-muted-foreground text-xs">
            {t('form.fileHint', { max: MAX_EVIDENCE_MB })}
          </p>
          {missing === 'file' ? (
            <p className="text-destructive-foreground text-xs">{t('problem.file')}</p>
          ) : null}
        </div>
      </fieldset>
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
      <div className="flex flex-wrap gap-2">
        <Button type="submit" size="sm" disabled={busy}>
          <UploadIcon aria-hidden="true" />
          {t('form.submit')}
        </Button>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => {
            abort.current?.abort();
            onCancel();
          }}
        >
          {t('form.cancel')}
        </Button>
      </div>
    </form>
  );
}
