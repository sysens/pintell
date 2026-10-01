'use client';

import { httpUrlSchema, type DocumentState, type UploadKind } from '@pintell/contracts';
import { Badge, Button, cn, Input, Label } from '@pintell/ui';
import { CircleCheckIcon, FileUpIcon, LinkIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useId, useRef, useState, type DragEvent, type SyntheticEvent } from 'react';

import { UPLOAD_ACCEPT } from '@/lib/uploads/files';
import type { UploadTask } from '@/lib/uploads/use-upload-tasks';

import { HeldDocumentRow } from './held-document-row';
import { UploadTaskRow } from './upload-task-row';

export interface DocumentSlotProps {
  kind: UploadKind;
  title: string;
  hint: string;
  held: readonly DocumentState[];
  tasks: readonly UploadTask[];
  /** A tender has one ToR and one bidding document: those slots close once filled. */
  closed: boolean;
  onFile: (kind: UploadKind, file: File) => void;
  onUrl: (kind: UploadKind, url: string) => void;
  onDismiss: (taskId: string) => void;
}

/**
 * One kind of tender document: what is held, what is on its way, and a place
 * to put it — a drop target, a file picker and a link box, because that is
 * how documents actually arrive (an attachment, or a shared-drive link).
 */
export function DocumentSlot({
  kind,
  title,
  hint,
  held,
  tasks,
  closed,
  onFile,
  onUrl,
  onDismiss,
}: DocumentSlotProps) {
  const t = useTranslations('webCompliance.documents');
  const inputId = useId();
  const picker = useRef<HTMLInputElement | null>(null);
  const [over, setOver] = useState(false);
  const [linkOpen, setLinkOpen] = useState(false);
  const [url, setUrl] = useState('');
  const [urlInvalid, setUrlInvalid] = useState(false);

  function onDrop(event: DragEvent<HTMLDivElement>): void {
    event.preventDefault();
    setOver(false);
    if (closed) {
      return;
    }
    for (const file of Array.from(event.dataTransfer.files)) {
      onFile(kind, file);
    }
  }

  function submitUrl(event: SyntheticEvent<HTMLFormElement>): void {
    event.preventDefault();
    const parsed = httpUrlSchema.safeParse(url.trim());
    if (!parsed.success) {
      setUrlInvalid(true);
      return;
    }
    onUrl(kind, parsed.data);
    setUrl('');
    setUrlInvalid(false);
    setLinkOpen(false);
  }

  return (
    <div
      onDragOver={(event) => {
        event.preventDefault();
        setOver(!closed);
      }}
      onDragLeave={() => {
        setOver(false);
      }}
      onDrop={onDrop}
      className={cn(
        'flex flex-col gap-2.5 rounded-lg border p-3.5 transition-colors duration-150',
        over
          ? 'border-primary bg-primary/5 border-dashed'
          : held.length === 0
            ? 'border-border-strong bg-muted/30 border-dashed'
            : 'bg-card',
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-heading text-sm font-semibold">{title}</h3>
        {held.length > 0 ? (
          <Badge variant="success-light" radius="full">
            <CircleCheckIcon aria-hidden="true" />
            {t('held')}
          </Badge>
        ) : null}
      </div>
      {held.length === 0 && tasks.length === 0 ? (
        <p className="text-muted-foreground text-xs">{hint}</p>
      ) : null}
      {held.length > 0 ? (
        <ul className="flex flex-col gap-1">
          {held.map((document) => (
            <HeldDocumentRow key={document.id} document={document} />
          ))}
        </ul>
      ) : null}
      {tasks.length > 0 ? (
        <ul className="flex flex-col gap-1.5">
          {tasks.map((task) => (
            <UploadTaskRow key={task.id} task={task} onDismiss={onDismiss} />
          ))}
        </ul>
      ) : null}
      {closed ? (
        <p className="text-success-foreground flex items-center gap-1.5 text-xs">
          <CircleCheckIcon aria-hidden="true" className="size-3.5" />
          {t('complete')}
        </p>
      ) : (
        <div className="flex flex-col gap-2">
          <p className="text-muted-foreground flex flex-wrap items-center gap-1 text-xs">
            <FileUpIcon aria-hidden="true" className="size-3.5" />
            {t('drop')}
            <Button
              variant="link"
              size="sm"
              className="h-auto p-0 text-xs max-sm:min-h-11"
              onClick={() => {
                picker.current?.click();
              }}
            >
              {t('choose')}
            </Button>
          </p>
          <input
            ref={picker}
            id={inputId}
            type="file"
            multiple={kind === 'other'}
            accept={UPLOAD_ACCEPT}
            className="sr-only"
            tabIndex={-1}
            aria-label={t('chooseFor', { slot: title })}
            onChange={(event) => {
              for (const file of Array.from(event.target.files ?? [])) {
                onFile(kind, file);
              }
              event.target.value = '';
            }}
          />
          {linkOpen ? (
            <form onSubmit={submitUrl} className="flex flex-col gap-1.5" noValidate>
              <Label htmlFor={`${inputId}-url`} className="text-xs">
                {t('urlLabel')}
              </Label>
              <div className="flex gap-2">
                <Input
                  id={`${inputId}-url`}
                  type="url"
                  inputMode="url"
                  value={url}
                  onChange={(event) => {
                    setUrl(event.target.value);
                    setUrlInvalid(false);
                  }}
                  aria-invalid={urlInvalid}
                  aria-describedby={urlInvalid ? `${inputId}-url-error` : undefined}
                  placeholder={t('urlPlaceholder')}
                  className="h-8 text-xs"
                />
                <Button type="submit" size="sm">
                  {t('urlSubmit')}
                </Button>
              </div>
              {urlInvalid ? (
                <p id={`${inputId}-url-error`} className="text-destructive text-xs">
                  {t('urlInvalid')}
                </p>
              ) : null}
            </form>
          ) : (
            <Button
              variant="outline"
              size="sm"
              className="bg-background w-fit max-sm:h-11"
              onClick={() => {
                setLinkOpen(true);
              }}
            >
              <LinkIcon aria-hidden="true" />
              {t('pasteLink')}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
