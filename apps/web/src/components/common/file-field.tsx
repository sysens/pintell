'use client';

import { cn } from '@pintell/ui';
import { PaperclipIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';

/**
 * A single-file picker in the site's own words: the browser's control reads
 * "Choose file / No file chosen" in the browser's language whatever the page
 * is in, so the input is hidden and a pill-shaped label opens it, with the
 * chosen file's name beside it. The input keeps its id, so the field's own
 * `<label htmlFor>` and `aria-describedby` still name and describe it.
 */
export function FileField({
  id,
  accept,
  file,
  onFile,
  disabled = false,
  invalid = false,
  describedBy,
}: {
  id: string;
  accept: string;
  file: File | null;
  onFile: (file: File | null) => void;
  disabled?: boolean;
  invalid?: boolean;
  describedBy?: string;
}) {
  const t = useTranslations('common.form');
  return (
    <div
      className={cn(
        'flex min-w-0 items-center gap-3 border border-dashed px-3 py-2.5',
        invalid ? 'border-destructive' : 'border-foreground/25',
        disabled && 'opacity-60',
      )}
    >
      <input
        id={id}
        type="file"
        accept={accept}
        disabled={disabled}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        className="peer sr-only"
        onChange={(event) => {
          onFile(event.target.files?.[0] ?? null);
        }}
      />
      <label
        htmlFor={id}
        className={cn(
          'border-foreground/30 text-heading peer-focus-visible:ring-ring inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-full border px-3.5 font-mono text-[0.6875rem] tracking-[0.03em] uppercase transition-colors duration-150 peer-focus-visible:ring-2',
          disabled ? 'cursor-not-allowed' : 'hover:border-foreground cursor-pointer',
        )}
      >
        <PaperclipIcon aria-hidden="true" className="size-3.5" />
        {t('chooseFile')}
      </label>
      <span
        className={cn('min-w-0 truncate text-sm', file === null && 'text-muted-foreground')}
        title={file?.name}
      >
        {file === null ? t('noFile') : file.name}
      </span>
    </div>
  );
}
