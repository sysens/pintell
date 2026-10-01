'use client';

import { Skeleton } from '@pintell/ui';
import { useQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useCallback, useRef, useState } from 'react';

import { PdfPageCanvas } from '@/components/source-viewer/pdf-page-canvas';
import { TextSource } from '@/components/source-viewer/text-source';
import { ViewerNote } from '@/components/source-viewer/viewer-note';
import { Link } from '@/i18n/navigation';
import { useApiClient, useApiErrorMessage } from '@/lib/api/browser';
import type { DockedCitation } from '@/lib/citations/dock-store';
import { useElementWidth } from '@/lib/dom/viewport';
import { usePdfDocument } from '@/lib/pdf/use-pdf-document';
import { routes } from '@/lib/routes';

type PdfCitation = Extract<DockedCitation['citation'], { kind: 'pdf' }>;
type TextCitation = Extract<DockedCitation['citation'], { kind: 'text' }>;

function PdfPassage({ citation }: { citation: PdfCitation }) {
  const t = useTranslations('webChat.dock');
  const box = useRef<HTMLDivElement | null>(null);
  const width = useElementWidth(box);
  const document = usePdfDocument(citation.documentId);
  const [failed, setFailed] = useState(false);
  const onRenderError = useCallback(() => {
    setFailed(true);
  }, []);
  const scale = width > 24 ? Math.min((width - 24) / citation.pageWidth, 2) : 0;
  return (
    <div ref={box} className="bg-muted/60 h-full overflow-y-auto p-3">
      <p className="text-muted-foreground pb-2 text-xs">{t('page', { page: citation.page })}</p>
      {document.status === 'failed' || failed ? (
        <ViewerNote tone="error">{t('pdfFailed')}</ViewerNote>
      ) : (
        <PdfPageCanvas
          pdf={document.status === 'ready' ? document.pdf : null}
          pageNumber={citation.page}
          pageWidth={citation.pageWidth}
          pageHeight={citation.pageHeight}
          scale={scale}
          highlights={citation.boxes.map((pdfBox, index) => ({
            ...pdfBox,
            id: `box-${String(index)}`,
          }))}
          label={t('page', { page: citation.page })}
          onRenderError={onRenderError}
        />
      )}
    </div>
  );
}

function TextPassage({ citation, snippet }: { citation: TextCitation; snippet: string }) {
  const api = useApiClient();
  const describe = useApiErrorMessage();
  const source = useQuery({
    queryKey: ['search-source', citation.chunkId],
    queryFn: ({ signal }) => api.search.source(citation.chunkId, { signal }),
    staleTime: 10 * 60_000,
  });
  if (source.data !== undefined) {
    return (
      <TextSource
        text={source.data.text}
        blocks={source.data.blocks}
        marks={[{ start: citation.start, end: citation.end }]}
      />
    );
  }
  if (source.error !== null) {
    return (
      <div className="flex flex-col gap-2 p-4 text-sm">
        <ViewerNote tone="error">{describe(source.error)}</ViewerNote>
        <blockquote className="bg-subtle rounded-md border-l-2 px-3 py-2">{snippet}</blockquote>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-2 p-4" aria-busy="true">
      <Skeleton className="h-4 w-full" />
      <Skeleton className="h-4 w-5/6" />
      <Skeleton className="h-4 w-2/3" />
    </div>
  );
}

/** The cited passage, as it stands in its source: a PDF page with the boxes, or the text with the range marked. */
export function CitationDock({ cited }: { cited: DockedCitation }) {
  const t = useTranslations('webChat.dock');
  const types = useTranslations('enums.citationSourceType');
  return (
    <div className="flex h-full flex-col">
      <div className="text-muted-foreground flex flex-wrap items-center gap-x-3 gap-y-1 border-b px-4 py-2 text-xs">
        <span>{types(cited.sourceType)}</span>
        {cited.noticeId === null ? null : (
          <Link
            href={routes.tenderById(cited.noticeId)}
            className="text-link font-semibold hover:underline"
          >
            {t('openTender')}
          </Link>
        )}
      </div>
      <div className="min-h-0 flex-1">
        {cited.citation.kind === 'pdf' ? (
          <PdfPassage key={cited.key} citation={cited.citation} />
        ) : (
          <TextPassage key={cited.key} citation={cited.citation} snippet={cited.snippet} />
        )}
      </div>
    </div>
  );
}
