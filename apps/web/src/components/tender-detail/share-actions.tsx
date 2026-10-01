'use client';

import { Button, toast } from '@pintell/ui';
import { PrinterIcon, Share2Icon } from 'lucide-react';

export interface ShareActionsProps {
  title: string;
  labels: { share: string; print: string; copied: string; copyFailed: string };
}

/**
 * Share (the system share sheet where there is one, otherwise the link is
 * copied) and Print (the print stylesheet drops the page chrome).
 */
export function ShareActions({ title, labels }: ShareActionsProps) {
  async function share() {
    const url = window.location.href;
    if ('share' in navigator) {
      try {
        await navigator.share({ title, url });
        return;
      } catch (error) {
        // Closing the share sheet is a choice, not a failure; anything else falls back to copying.
        if (error instanceof DOMException && error.name === 'AbortError') {
          return;
        }
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      toast.success(labels.copied);
    } catch {
      toast.error(labels.copyFailed);
    }
  }

  return (
    <div className="flex flex-wrap gap-2 print:hidden">
      <Button
        variant="outline"
        size="sm"
        className="max-sm:h-11"
        onClick={() => {
          void share();
        }}
      >
        <Share2Icon aria-hidden="true" />
        {labels.share}
      </Button>
      <Button
        variant="outline"
        size="sm"
        className="max-sm:h-11"
        onClick={() => {
          window.print();
        }}
      >
        <PrinterIcon aria-hidden="true" />
        {labels.print}
      </Button>
    </div>
  );
}
