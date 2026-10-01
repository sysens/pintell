'use client';

import { uploadKindSchema } from '@pintell/contracts';
import { Button } from '@pintell/ui';
import { FileIcon, Trash2Icon, UploadIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useRef, useState } from 'react';

import { nextRowKey } from '@/features/expert-form/draft';
import { useFormat } from '@/lib/format/use-format';

import { EnumSelect } from './choice-controls';
import { NoticeField } from './controls';
import type { PendingFile } from './draft';
import { checkUploadFile, MAX_UPLOAD_MEGABYTES, UPLOAD_ACCEPT } from './upload-files';

export type FilesUpdate = (update: (files: PendingFile[]) => PendingFile[]) => void;

/**
 * Files picked for upload, each with the kind it is filed as. A file the upload endpoint
 * would refuse (type, size, empty) is refused here with its reason and never listed.
 * The bytes go up after the notice is saved; until then nothing leaves the browser.
 */
export function PendingFiles({
  files,
  onChange,
}: {
  files: readonly PendingFile[];
  onChange: FilesUpdate;
}) {
  const t = useTranslations('consoleNoticeForm.files');
  const tKind = useTranslations('enums.documentKind');
  const format = useFormat();
  const input = useRef<HTMLInputElement>(null);
  const [refused, setRefused] = useState<string[]>([]);
  const kinds = uploadKindSchema.options.map((kind) => ({ value: kind, label: tKind(kind) }));

  function pick(list: FileList | null) {
    const accepted: PendingFile[] = [];
    const reasons: string[] = [];
    for (const file of Array.from(list ?? [])) {
      const checked = checkUploadFile(file);
      if (checked.ok) {
        accepted.push({ key: nextRowKey(), file, kind: 'other' });
      } else {
        reasons.push(t(checked.reason, { name: file.name, size: MAX_UPLOAD_MEGABYTES }));
      }
    }
    setRefused(reasons);
    onChange((current) => [...current, ...accepted]);
  }

  return (
    <div className="flex flex-col gap-3">
      {files.length === 0 ? (
        <p className="text-muted-foreground text-sm">{t('none')}</p>
      ) : (
        <ul className="flex flex-col divide-y rounded-md border" aria-label={t('pending')}>
          {files.map((pending) => (
            <li key={pending.key} className="flex flex-wrap items-end gap-3 p-3">
              <div className="flex min-w-0 flex-1 items-center gap-2 self-center">
                <FileIcon className="text-muted-foreground size-4 shrink-0" aria-hidden="true" />
                <span className="truncate text-sm font-medium">{pending.file.name}</span>
                <span className="text-muted-foreground shrink-0 text-xs tabular-nums">
                  {t('size', {
                    size: format.number(Math.max(1, Math.round(pending.file.size / 1024))),
                  })}
                </span>
              </div>
              <NoticeField label={t('kind', { name: pending.file.name })} className="w-56">
                {(control) => (
                  <EnumSelect
                    control={control}
                    value={pending.kind}
                    options={kinds}
                    onChange={(kind) => {
                      onChange((current) =>
                        current.map((item) =>
                          item.key === pending.key ? { ...item, kind } : item,
                        ),
                      );
                    }}
                  />
                )}
              </NoticeField>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                className="text-muted-foreground hover:text-destructive size-9"
                aria-label={t('remove', { name: pending.file.name })}
                title={t('remove', { name: pending.file.name })}
                onClick={() => {
                  onChange((current) => current.filter((item) => item.key !== pending.key));
                }}
              >
                <Trash2Icon aria-hidden="true" />
              </Button>
            </li>
          ))}
        </ul>
      )}
      {refused.length === 0 ? null : (
        <ul className="text-destructive flex flex-col gap-0.5 text-xs" aria-live="polite">
          {refused.map((reason) => (
            <li key={reason}>{reason}</li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => {
            input.current?.click();
          }}
        >
          <UploadIcon aria-hidden="true" />
          {t('choose')}
        </Button>
        <p className="text-muted-foreground text-xs">{t('hint', { size: MAX_UPLOAD_MEGABYTES })}</p>
        <input
          ref={input}
          type="file"
          multiple
          accept={UPLOAD_ACCEPT}
          aria-label={t('choose')}
          tabIndex={-1}
          className="sr-only"
          onChange={(event) => {
            pick(event.target.files);
            // The same file can be picked again after it was removed.
            event.target.value = '';
          }}
        />
      </div>
    </div>
  );
}
