'use client';

import { Button, Label, Textarea, toast } from '@pintell/ui';
import { CheckIcon, CopyIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';

import { clarificationLetter } from '@/lib/compliance/jv';

/**
 * The question M3 §4.5 says to send when a tender allows a joint venture
 * without saying how it is measured: do the thresholds apply to each member
 * or to the members combined? Drafted from the tender's own title and
 * reference; the firm reads it, completes it and sends it itself.
 */
export function JvClarificationLetter({
  title,
  reference,
}: {
  title: string;
  reference: string | null;
}) {
  const t = useTranslations('webCompliance.jv.letter');
  const id = useId();
  const [copied, setCopied] = useState(false);
  const text = clarificationLetter({
    subject: t('subject', { title }),
    reference: reference === null ? null : t('reference', { reference }),
    body: t('body'),
  });

  async function copy(): Promise<void> {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      toast.success(t('copied'));
    } catch {
      toast.error(t('copyFailed'));
    }
  }

  return (
    <div className="flex flex-col gap-2 border-t pt-3">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div className="flex flex-col gap-0.5">
          <Label htmlFor={id} className="text-heading text-sm font-semibold">
            {t('title')}
          </Label>
          <p className="text-muted-foreground text-xs">{t('lead')}</p>
        </div>
        <Button
          variant="outline"
          size="sm"
          className="max-sm:h-11"
          onClick={() => {
            void copy();
          }}
        >
          {copied ? <CheckIcon aria-hidden="true" /> : <CopyIcon aria-hidden="true" />}
          {t('copy')}
        </Button>
      </div>
      <Textarea id={id} readOnly value={text} rows={12} className="font-sans text-sm" />
    </div>
  );
}
