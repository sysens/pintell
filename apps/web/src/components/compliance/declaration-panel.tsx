'use client';

import type { AssessedRequirement } from '@pintell/contracts';
import { Button, cn } from '@pintell/ui';
import { TriangleAlertIcon, UndoIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';

import type { Answer } from '@/lib/compliance/declaration-sync';

import { DeclarationControl } from './declaration-control';

export interface DeclarationPanelProps {
  requirement: AssessedRequirement;
  /** The answer to show: the optimistic one while a write is in flight. */
  answer: Answer;
  saving: boolean;
  onAnswer: (answer: Answer) => void;
}

/**
 * Where the vendor's own answer goes. A yes/no is offered only where the
 * profile leaves the criterion open (`engineVerdict: unknown`): there it
 * settles the question, and the page says the verdict now rests on the
 * vendor's word. Where the profile decides, no switch is offered — an answer
 * could not change the verdict — and an answer given earlier is shown beside
 * the profile's verdict, flagged when it contradicts it, with a way to withdraw it.
 */
export function DeclarationPanel({ requirement, answer, saving, onAnswer }: DeclarationPanelProps) {
  const t = useTranslations('webCompliance.declare');
  const enums = useTranslations('enums');
  if (requirement.engineVerdict === 'unknown') {
    return (
      <DeclarationControl
        value={answer}
        saving={saving}
        decidedByAnswer={requirement.decidedBy === 'declaration'}
        onChange={onAnswer}
      />
    );
  }
  if (answer === null) {
    return <p className="text-muted-foreground text-xs">{t('settledByProfile')}</p>;
  }
  const conflict = (answer === 'yes') !== (requirement.engineVerdict === 'satisfied');
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <p
        role={conflict ? 'alert' : undefined}
        className={cn(
          'flex items-start gap-1.5 text-xs',
          conflict ? 'text-warning-foreground font-medium' : 'text-muted-foreground',
        )}
      >
        {conflict ? (
          <TriangleAlertIcon aria-hidden="true" className="mt-px size-3.5 shrink-0" />
        ) : null}
        {conflict
          ? t('conflict', { verdict: enums(`verdict.${requirement.engineVerdict}`) })
          : t('agrees')}
      </p>
      <Button
        variant="outline"
        size="sm"
        className="h-7 text-xs max-sm:min-h-11"
        disabled={saving}
        onClick={() => {
          onAnswer(null);
        }}
      >
        <UndoIcon aria-hidden="true" className="size-3.5" />
        {t('withdraw')}
      </Button>
    </div>
  );
}
