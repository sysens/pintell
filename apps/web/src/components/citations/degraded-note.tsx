'use client';

import type { RetrievalDegradedReason, RetrievalMode } from '@pintell/contracts';
import { TriangleAlertIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';

/**
 * Shown whenever retrieval ran in a degraded mode — never hidden: a keyword
 * answer is a weaker answer and the reader is entitled to know it.
 */
export function DegradedNote({
  retrieval,
  reason,
}: {
  retrieval: RetrievalMode | null;
  reason: RetrievalDegradedReason | null;
}) {
  const reasons = useTranslations('enums.retrievalDegradedReason');
  const modes = useTranslations('enums.retrievalMode');
  if (reason === null && (retrieval === null || retrieval === 'hybrid')) {
    return null;
  }
  return (
    <p
      role="status"
      className="border-warning/50 bg-warning/10 flex items-start gap-2 rounded-md border px-3 py-2 text-xs"
    >
      <TriangleAlertIcon
        aria-hidden="true"
        className="text-warning-foreground mt-0.5 size-3.5 shrink-0"
      />
      <span>{reason === null ? modes(retrieval ?? 'hybrid') : reasons(reason)}</span>
    </p>
  );
}
