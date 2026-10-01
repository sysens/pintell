'use client';

import { Button, toast } from '@pintell/ui';
import { CheckIcon, CopyIcon } from 'lucide-react';
import { useState } from 'react';

export interface CopyValueProps {
  value: string;
  labels: { copy: string; copied: string; failed: string };
}

/** Copies one value (a reference, an address) and says so; the value itself stays selectable beside it. */
export function CopyValue({ value, labels }: CopyValueProps) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      toast.success(labels.copied);
    } catch {
      toast.error(labels.failed);
    }
  }
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      className="shrink-0 max-sm:size-11"
      aria-label={labels.copy}
      title={labels.copy}
      onClick={() => {
        void copy();
      }}
    >
      {copied ? <CheckIcon aria-hidden="true" /> : <CopyIcon aria-hidden="true" />}
      <span className="max-sm:sr-only">{labels.copy}</span>
    </Button>
  );
}
