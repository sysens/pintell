'use client';

import type { SourceViewerPayload } from '@pintell/contracts';
import { SelectField, Skeleton } from '@pintell/ui';
import { useTranslations } from 'next-intl';
import { useId, useMemo } from 'react';

import { PdfSource } from '@/components/source-viewer/pdf-source';
import { TextSource } from '@/components/source-viewer/text-source';
import { ViewerNote } from '@/components/source-viewer/viewer-note';
import { useApiErrorMessage } from '@/lib/api/browser';
import { useSource, useTenderDocuments } from '@/lib/compliance/queries';

export interface SourcePaneProps {
  tenderId: string;
  activeRequirementId: string | null;
  /** The document chosen in the pane; null lets the server pick the best source. */
  documentId: string | null;
  onDocumentChange: (documentId: string | null) => void;
}

const BEST = '';

function SourceView({
  payload,
  activeRequirementId,
}: {
  payload: SourceViewerPayload;
  activeRequirementId: string | null;
}) {
  const t = useTranslations('webCompliance.source');
  if (payload.mode === 'pdf') {
    const spanIds =
      payload.highlights.find((highlight) => highlight.requirementId === activeRequirementId)
        ?.spanIds ?? [];
    return (
      <PdfSource
        key={payload.documentId}
        documentId={payload.documentId}
        pages={payload.pages}
        spans={payload.spans}
        activeSpanIds={spanIds}
        notLocated={activeRequirementId !== null && spanIds.length === 0}
        labels={{
          page: (page) => t('page', { page }),
          loading: t('loadingPdf'),
          failed: t('pdfFailed'),
          notLocated: t('notLocated'),
        }}
      />
    );
  }
  const marks = payload.ranges.filter((range) => range.requirementId === activeRequirementId);
  return (
    <TextSource
      text={payload.text}
      blocks={payload.blocks}
      marks={marks}
      notes={
        <>
          {payload.pdfUnavailableReason === null ? null : (
            <ViewerNote>{t(`pdfUnavailable.${payload.pdfUnavailableReason}`)}</ViewerNote>
          )}
          {activeRequirementId !== null && marks.length === 0 ? (
            <ViewerNote>{t('notLocated')}</ViewerNote>
          ) : null}
        </>
      }
    />
  );
}

/**
 * The tender beside its requirements, at the active requirement's quote. The
 * server chooses the mode from what the requirements were read out of; the
 * vendor may switch to any other readable document.
 */
export function SourcePane({
  tenderId,
  activeRequirementId,
  documentId,
  onDocumentChange,
}: SourcePaneProps) {
  const t = useTranslations('webCompliance.source');
  const describe = useApiErrorMessage();
  const selectId = useId();
  const source = useSource(tenderId, documentId, true);
  const documents = useTenderDocuments(tenderId);
  const readable = useMemo(
    () =>
      [...(documents.data?.mirrored ?? []), ...(documents.data?.uploads ?? [])].filter(
        (document) => document.stage === 'ready' && document.status !== 'no_text',
      ),
    [documents.data],
  );
  return (
    <div className="flex h-full flex-col">
      {readable.length > 0 ? (
        <div className="flex items-center gap-2 border-b px-4 py-2">
          <label htmlFor={selectId} className="text-muted-foreground shrink-0 text-xs">
            {t('document')}
          </label>
          <SelectField
            id={selectId}
            value={documentId ?? BEST}
            onValueChange={(next) => {
              onDocumentChange(next === BEST ? null : next);
            }}
            options={readable.map((document) => ({
              value: document.id,
              label: document.filename ?? document.url ?? document.id,
            }))}
            emptyLabel={t('best')}
            size="sm"
            className="flex-1 text-xs"
          />
        </div>
      ) : null}
      <div className="min-h-0 flex-1">
        {source.data !== undefined ? (
          <SourceView payload={source.data} activeRequirementId={activeRequirementId} />
        ) : source.error !== null ? (
          <div className="p-4">
            <ViewerNote tone="error">{describe(source.error)}</ViewerNote>
          </div>
        ) : (
          <div className="flex flex-col gap-2 p-4" aria-busy="true">
            <Skeleton className="h-4 w-2/3" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-5/6" />
          </div>
        )}
      </div>
    </div>
  );
}
