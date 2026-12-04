'use client';

import { Button } from '@pintell/ui';
import { DownloadIcon, LoaderCircleIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';

import type { Sheet } from '@/lib/experts/search-export';

/**
 * Downloads the search as an Excel workbook. The rows are built on the server
 * in the reader's language; the spreadsheet library loads only on the click.
 */
export function SearchExport({ filename, sheets }: { filename: string; sheets: readonly Sheet[] }) {
  const t = useTranslations('webExperts.search.export');
  const [state, setState] = useState<'idle' | 'busy' | 'failed'>('idle');

  async function download() {
    setState('busy');
    try {
      const { utils, writeFile } = await import('xlsx');
      const book = utils.book_new();
      for (const sheet of sheets) {
        utils.book_append_sheet(
          book,
          utils.aoa_to_sheet(sheet.rows.map((row) => [...row])),
          sheet.name,
        );
      }
      writeFile(book, filename, { compression: true });
      setState('idle');
    } catch {
      setState('failed');
    }
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => void download()}
        disabled={state === 'busy'}
      >
        {state === 'busy' ? (
          <LoaderCircleIcon
            aria-hidden="true"
            className="animate-spin motion-reduce:animate-none"
          />
        ) : (
          <DownloadIcon aria-hidden="true" />
        )}
        {t('button')}
      </Button>
      {state === 'failed' ? (
        <p role="alert" className="text-destructive text-xs">
          {t('failed')}
        </p>
      ) : null}
    </div>
  );
}
