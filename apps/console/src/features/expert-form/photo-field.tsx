'use client';

import { ensureError, EXPERT_PHOTO_CONTENT_TYPES } from '@pintell/contracts';
import { Avatar, AvatarFallback, AvatarImage, Button, cn, Progress } from '@pintell/ui';
import { ImageIcon, UploadIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';

import { useErrorText } from '@/components/feedback/use-feedback';

import { useExpertFormApi } from './api-context';
import type { FieldControl } from './form-field';
import { checkPhotoFile, MAX_PHOTO_MEGABYTES, PhotoUploadError, putPhoto } from './photo-upload';

type UploadState =
  | { kind: 'idle' }
  | { kind: 'uploading'; percent: number }
  | { kind: 'uploaded' }
  | { kind: 'removed' }
  | { kind: 'cancelled' }
  | { kind: 'invalid'; reason: 'wrongType' | 'tooLarge' | 'empty' }
  | { kind: 'failed'; error: Error };

/**
 * The expert's photo: checked in the browser, uploaded straight to storage through a
 * presigned PUT (with progress and cancel), then referenced by its key when the profile is
 * saved. The local file is previewed through an object URL, revoked when replaced.
 */
export function PhotoField({
  control,
  photoKey,
  saved,
  onChange,
  onBusyChange,
}: {
  control: FieldControl;
  photoKey: string | null;
  /** The stored photo, shown while the draft still points at it. */
  saved: { key: string; url: string } | null;
  onChange: (photoKey: string | null) => void;
  onBusyChange: (busy: boolean) => void;
}) {
  const t = useTranslations('consoleExpertForm.photo');
  const api = useExpertFormApi();
  const errorText = useErrorText();
  const inputRef = useRef<HTMLInputElement>(null);
  const uploadRef = useRef<{ controller: AbortController | null }>({ controller: null });
  const [state, setState] = useState<UploadState>({ kind: 'idle' });
  const [preview, setPreview] = useState<string | null>(null);

  useEffect(
    () => () => {
      if (preview !== null) {
        URL.revokeObjectURL(preview);
      }
    },
    [preview],
  );
  useEffect(() => {
    const upload = uploadRef.current;
    return () => {
      upload.controller?.abort();
    };
  }, []);

  const shown = preview ?? (saved !== null && saved.key === photoKey ? saved.url : null);
  const uploading = state.kind === 'uploading';

  async function upload(file: File) {
    const check = checkPhotoFile(file);
    if (!check.ok) {
      setState({ kind: 'invalid', reason: check.reason });
      return;
    }
    const controller = new AbortController();
    uploadRef.current.controller = controller;
    setState({ kind: 'uploading', percent: 0 });
    onBusyChange(true);
    try {
      const ticket = await api.experts.photoUpload(
        { contentType: check.contentType, sizeBytes: file.size },
        { signal: controller.signal },
      );
      await putPhoto({
        url: ticket.uploadUrl,
        headers: ticket.headers,
        file,
        signal: controller.signal,
        onProgress: (ratio) => {
          setState({ kind: 'uploading', percent: Math.round(ratio * 100) });
        },
      });
      setPreview(URL.createObjectURL(file));
      onChange(ticket.photoKey);
      setState({ kind: 'uploaded' });
    } catch (caught) {
      setState(
        controller.signal.aborted
          ? { kind: 'cancelled' }
          : { kind: 'failed', error: ensureError(caught) },
      );
    } finally {
      uploadRef.current.controller = null;
      onBusyChange(false);
    }
  }

  function describe(current: UploadState): string | null {
    switch (current.kind) {
      case 'idle':
        return null;
      case 'uploading':
        return t('uploading', { percent: current.percent });
      case 'uploaded':
        return t('uploaded');
      case 'removed':
        return t('removed');
      case 'cancelled':
        return t('cancelled');
      case 'invalid':
        return current.reason === 'wrongType'
          ? t('wrongType')
          : current.reason === 'empty'
            ? t('empty')
            : t('tooLarge', { size: MAX_PHOTO_MEGABYTES });
      case 'failed': {
        const { error } = current;
        if (error instanceof PhotoUploadError) {
          return error.reason === 'rejected'
            ? t('rejected', { status: error.status ?? 0 })
            : t(error.reason === 'network' ? 'network' : 'cancelled');
        }
        return errorText(error).message;
      }
    }
  }

  const message = describe(state);
  const failed = state.kind === 'invalid' || state.kind === 'failed';

  return (
    <div className="flex items-start gap-4">
      <Avatar className="size-20 rounded-md border">
        {shown === null ? null : <AvatarImage src={shown} alt="" />}
        <AvatarFallback className="rounded-md" aria-label={t('noPhoto')}>
          <ImageIcon className="text-muted-foreground size-6" aria-hidden="true" />
        </AvatarFallback>
      </Avatar>
      <div className="flex min-w-0 flex-col gap-2">
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            id={control.id}
            aria-describedby={control.describedBy}
            disabled={uploading}
            onClick={() => {
              inputRef.current?.click();
            }}
          >
            <UploadIcon aria-hidden="true" />
            {photoKey === null ? t('choose') : t('replace')}
          </Button>
          {uploading ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                uploadRef.current.controller?.abort();
              }}
            >
              {t('cancel')}
            </Button>
          ) : photoKey === null ? null : (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="text-destructive"
              onClick={() => {
                onChange(null);
                setPreview(null);
                setState(saved === null ? { kind: 'idle' } : { kind: 'removed' });
              }}
            >
              {t('remove')}
            </Button>
          )}
        </div>
        <input
          ref={inputRef}
          type="file"
          accept={EXPERT_PHOTO_CONTENT_TYPES.join(',')}
          className="hidden"
          tabIndex={-1}
          aria-hidden="true"
          onChange={(event) => {
            const file = event.target.files?.[0];
            // Cleared so choosing the same file again still triggers a change.
            event.target.value = '';
            if (file !== undefined) {
              void upload(file);
            }
          }}
        />
        {state.kind === 'uploading' ? (
          <Progress value={state.percent} aria-label={t('progress')} className="w-56" />
        ) : null}
        <p
          role={failed ? 'alert' : 'status'}
          className={cn('text-xs', failed ? 'text-destructive' : 'text-muted-foreground')}
        >
          {message}
        </p>
      </div>
    </div>
  );
}
