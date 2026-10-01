'use client';

import { Button } from '@pintell/ui';
import { ExternalLinkIcon } from 'lucide-react';

import { useOpenDocument } from '@/lib/compliance/use-open-document';

/** Opens a held document in a new tab through its short-lived member link. */
export function OpenDocumentButton({
  documentId,
  labels,
}: {
  documentId: string;
  labels: { open: string; openName: string };
}) {
  const open = useOpenDocument();
  return (
    <Button
      variant="link"
      size="sm"
      className="h-auto shrink-0 p-0 text-xs max-sm:min-h-11"
      aria-label={labels.openName}
      onClick={() => {
        open(documentId);
      }}
    >
      {labels.open}
      <ExternalLinkIcon aria-hidden="true" className="size-3" />
    </Button>
  );
}
