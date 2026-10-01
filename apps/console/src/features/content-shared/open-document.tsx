'use client';

import { Button } from '@pintell/ui';
import { useMutation } from '@tanstack/react-query';
import { FileDownIcon, LoaderCircleIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { useFeedback } from '@/components/feedback/use-feedback';
import { useApi } from '@/lib/api/use-api';

/**
 * Opens a stored document through a presigned URL. The URL is requested on click, not
 * listed with the rows, because it expires within minutes of being issued.
 */
export function useOpenDocument() {
  const api = useApi();
  const { failed } = useFeedback();
  return useMutation({
    mutationFn: (documentId: string) => api.documents.fileUrl(documentId),
    onSuccess: (file) => {
      window.open(file.url, '_blank', 'noopener');
    },
    onError: failed,
  });
}

/** "Open" for a document whose bytes are stored; busy while the URL is being issued. */
export function OpenDocumentButton({ documentId, name }: { documentId: string; name: string }) {
  const t = useTranslations('consolePipeline.shared');
  const open = useOpenDocument();
  const label = open.isPending ? t('opening') : t('open');
  return (
    <Button
      variant="outline"
      size="sm"
      disabled={open.isPending}
      aria-busy={open.isPending}
      // Starts with the visible text, so voice control finds it; the file tells rows apart.
      aria-label={`${label} ${name}`}
      onClick={() => {
        open.mutate(documentId);
      }}
    >
      {open.isPending ? (
        <LoaderCircleIcon className="animate-spin" aria-hidden="true" />
      ) : (
        <FileDownIcon aria-hidden="true" />
      )}
      {label}
    </Button>
  );
}
