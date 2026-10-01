'use client';

import type { ConsoleRequirement, ReviewDecision } from '@pintell/contracts';
import { Button, KeyValueList, Label, Textarea } from '@pintell/ui';
import { CheckIcon, ExternalLinkIcon, XIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useId } from 'react';

import { SectionCard } from '@/components/data/section-card';
import type { Formatters } from '@/lib/format/use-format';

import { EvidenceQuote } from '../shared/evidence-quote';
import { NoticeCell, PrivateUploadMarker, SourceLink, useSourceHref } from '../shared/notice-cell';
import { ConfidenceValue, GroundingBadge, LayerValue } from '../shared/requirement-badges';
import { useKeyLabel } from '../shared/use-requirement-keys';

/** `reviewRequirementBodySchema` accepts notes up to this length. */
export const NOTE_MAX = 1000;

function Kbd({ children }: { children: string }) {
  return (
    <kbd
      aria-hidden="true"
      className="bg-background/20 ml-1 rounded-sm border px-1 font-mono text-[0.6875rem] leading-4"
    >
      {children}
    </kbd>
  );
}

/**
 * The selected requirement in full (the table clamps the quote), the note that goes with
 * the decision, and the decision buttons with their shortcut keys.
 */
export function QueueDetail({
  row,
  note,
  onNoteChange,
  onDecide,
  format,
}: {
  row: ConsoleRequirement;
  note: string;
  onNoteChange: (note: string) => void;
  onDecide: (decision: ReviewDecision) => void;
  format: Formatters;
}) {
  const t = useTranslations('consoleReview.queue');
  const tEnums = useTranslations('enums');
  const keyLabel = useKeyLabel();
  const sourceHref = useSourceHref()(row);
  const noteId = useId();
  const hintId = useId();
  const tooLong = note.trim().length > NOTE_MAX;

  return (
    <SectionCard title={t('detail.title')} contentClassName="flex flex-col gap-4">
      <KeyValueList
        layout="stacked"
        items={[
          {
            id: 'requirement',
            label: t('detail.requirement'),
            value: (
              <span className="flex flex-col gap-0.5">
                <span className="font-semibold">{keyLabel(row.key, row.labels)}</span>
                <span className="text-muted-foreground font-mono text-xs">{row.key}</span>
                <span>{row.description}</span>
              </span>
            ),
          },
          {
            id: 'quote',
            label: t('detail.quote'),
            value: <EvidenceQuote quote={row.evidenceQuote} clamp={false} />,
          },
          {
            id: 'notice',
            label: t('detail.notice'),
            value: <NoticeCell notice={row} format={format} />,
          },
          {
            id: 'grounding',
            label: t('detail.grounding'),
            value: <GroundingBadge grounding={row.grounding} />,
          },
          {
            id: 'confidence',
            label: t('detail.confidence'),
            value: <ConfidenceValue value={row.confidence} format={format} />,
          },
          {
            id: 'importance',
            label: t('detail.importance'),
            value: tEnums(`importance.${row.importance}`),
          },
          { id: 'layer', label: t('detail.layer'), value: <LayerValue layer={row.layer} /> },
          {
            id: 'source',
            label: t('detail.source'),
            value: (
              <span className="flex flex-col items-start gap-1">
                <SourceLink row={row} />
                <PrivateUploadMarker organizationId={row.ownerOrganizationId} />
              </span>
            ),
          },
        ]}
      />
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={noteId}>{t('note')}</Label>
        <Textarea
          id={noteId}
          value={note}
          rows={3}
          maxLength={NOTE_MAX}
          aria-describedby={hintId}
          aria-invalid={tooLong}
          onChange={(event) => {
            onNoteChange(event.target.value);
          }}
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              event.preventDefault();
              event.currentTarget.blur();
            }
          }}
        />
        <p
          id={hintId}
          className={tooLong ? 'text-destructive text-xs' : 'text-muted-foreground text-xs'}
        >
          {tooLong ? t('noteTooLong') : t('noteHint')}
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button
          variant="success"
          size="sm"
          disabled={tooLong}
          onClick={() => {
            onDecide('approved');
          }}
        >
          <CheckIcon aria-hidden="true" />
          {t('approve')}
          <Kbd>A</Kbd>
        </Button>
        <Button
          variant="outline"
          size="sm"
          className="text-destructive"
          disabled={tooLong}
          onClick={() => {
            onDecide('rejected');
          }}
        >
          <XIcon aria-hidden="true" />
          {t('reject')}
          <Kbd>R</Kbd>
        </Button>
        {sourceHref === null ? null : (
          <Button asChild variant="ghost" size="sm">
            <a href={sourceHref} target="_blank" rel="noopener noreferrer">
              <ExternalLinkIcon aria-hidden="true" />
              {t('openSource')}
              <Kbd>O</Kbd>
            </a>
          </Button>
        )}
      </div>
    </SectionCard>
  );
}
