'use client';

import type { AssessmentTrace } from '@pintell/contracts';
import { cn } from '@pintell/ui';
import { useTranslations } from 'next-intl';

import { VERDICT_STYLES } from './verdict';

function TraceNode({ trace }: { trace: AssessmentTrace }) {
  const enums = useTranslations('enums');
  const mark = VERDICT_STYLES[trace.verdict];
  const Icon = mark.icon;
  return (
    <li className="flex flex-col gap-1">
      <span className="flex items-start gap-1.5">
        <Icon aria-hidden="true" className={cn('mt-0.5 size-3.5 shrink-0', mark.text)} />
        <span className="sr-only">{enums(`verdict.${trace.verdict}`)}: </span>
        <span>{trace.detail === '' ? trace.label : trace.detail}</span>
      </span>
      {trace.children.length === 0 ? null : (
        <ul className="ml-1.5 flex flex-col gap-1 border-l pl-3">
          {trace.children.map((child, index) => (
            <TraceNode key={`${child.label}-${String(index)}`} trace={child} />
          ))}
        </ul>
      )}
    </li>
  );
}

/**
 * The evaluation the engine actually performed (legacy "show working"): each
 * step with its verdict, so the verdict above it can be checked, not trusted.
 * The step lines are the engine's own deterministic English.
 */
export function TraceTree({ trace }: { trace: AssessmentTrace }) {
  const t = useTranslations('webCompliance.trace');
  return (
    <ul aria-label={t('label')} lang="en" className="text-xs leading-relaxed">
      <TraceNode trace={trace} />
    </ul>
  );
}
