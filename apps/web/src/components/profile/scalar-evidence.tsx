'use client';

import { cn } from '@pintell/ui';
import { CircleCheckIcon, CircleDashedIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useController, useFormContext, useWatch } from 'react-hook-form';

import { listEntries } from '@/lib/profile/fields';
import type { CapabilityFormValues } from '@/lib/profile/form';

import { EvidenceControl } from './field-controls';

/**
 * Whether a declared fact is verified (a document backs it) or only claimed
 * (M3 §5: a claimed fact never meets a criterion), in words and an icon,
 * never by colour alone.
 */
export function EvidenceStatus({ verified }: { verified: boolean }) {
  const t = useTranslations('webProfile.evidence');
  const Icon = verified ? CircleCheckIcon : CircleDashedIcon;
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 text-xs',
        verified ? 'text-foreground' : 'text-muted-foreground',
      )}
    >
      <Icon aria-hidden="true" className="size-3.5 shrink-0" />
      {verified ? t('verified') : t('claimed')}
    </span>
  );
}

/**
 * The documents behind one single value (`capability.evidence[key]`), folded
 * under its input: the status shows at a glance, the picker opens on demand,
 * so the long legal section stays readable.
 */
export function ScalarEvidence({
  fieldKey,
  id,
  disabled,
}: {
  fieldKey: string;
  id: string;
  disabled: boolean;
}) {
  const t = useTranslations('webProfile.evidence.picker');
  const issues = useTranslations('webProfile.field.issue');
  const { control } = useFormContext<CapabilityFormValues>();
  const evidence = useController({ control, name: `evidence.${fieldKey}.value` });
  const declared = useWatch({ control, name: `scalars.${fieldKey}.value` });
  const count = listEntries(evidence.field.value).length;
  const summaryId = `${id}-summary`;
  return (
    <div className="flex flex-col gap-1">
      <details className="group">
        <summary
          id={summaryId}
          className="text-muted-foreground hover:text-foreground flex cursor-pointer list-none flex-wrap items-center gap-x-2 gap-y-0.5 text-xs select-none"
        >
          {declared.trim() === '' ? null : <EvidenceStatus verified={count > 0} />}
          <span className="underline-offset-2 group-open:underline">{t('count', { count })}</span>
        </summary>
        <div className="pt-2">
          <EvidenceControl
            id={id}
            labelledBy={summaryId}
            value={evidence.field.value}
            onChange={evidence.field.onChange}
            disabled={disabled}
            invalid={evidence.fieldState.error !== undefined}
          />
        </div>
      </details>
      {evidence.fieldState.error === undefined ? null : (
        <p className="text-destructive-foreground text-xs">{issues('unknown_evidence')}</p>
      )}
    </div>
  );
}
