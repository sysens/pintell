'use client';

import { cn } from '@pintell/ui';
import { useTranslations } from 'next-intl';

import { VERDICT_STYLES } from './verdict';

const VERDICTS = { pass: 'satisfied', fail: 'failed', unknown: 'unknown' } as const;

/**
 * The mandatory-requirements gate as a sentence. Three states, never two:
 * `null` means a mandatory requirement is still unknown, which is neither a
 * pass nor a failure and is never coerced into one.
 */
export function HardGateLine({ pass, className }: { pass: boolean | null; className?: string }) {
  const t = useTranslations('webCompliance.hardGate');
  const state = pass === null ? 'unknown' : pass ? 'pass' : 'fail';
  return (
    <p className={cn('text-sm', className)}>
      <span className="font-semibold">{t('label')}: </span>
      <span className={cn('font-medium', VERDICT_STYLES[VERDICTS[state]].text)}>{t(state)}</span>
    </p>
  );
}
