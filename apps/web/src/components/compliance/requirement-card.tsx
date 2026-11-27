'use client';

import type { AssessedRequirement, ScanCheck } from '@pintell/contracts';
import { Badge, Button, cn, type BadgeVariant } from '@pintell/ui';
import { ChevronDownIcon, CircleMinusIcon, LockIcon } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { memo, useId, useState } from 'react';

import type { Answer } from '@/lib/compliance/declaration-sync';
import { inLocale } from '@/lib/compliance/localized';

import { DeclarationPanel } from './declaration-panel';
import { EvidenceQuote } from './evidence-quote';
import { MissingInputs } from './missing-inputs';
import { TraceTree } from './trace-tree';
import { VERDICT_STYLES } from './verdict';

const IMPORTANCE_BADGES: Record<AssessedRequirement['importance'], BadgeVariant> = {
  high: 'invert-light',
  medium: 'outline',
  low: 'secondary',
};

/** What a criterion says of the second reading of the scan its quote comes from. */
const SCAN_CHECK_MESSAGE = {
  confirmed: 'scanConfirmed',
  differs: 'scanDiffers',
  unchecked: 'scanUnchecked',
} as const satisfies Record<ScanCheck, string>;

export interface RequirementCardProps {
  requirement: AssessedRequirement;
  answer: Answer;
  saving: boolean;
  /** The source pane is showing this requirement's quote. */
  active: boolean;
  onShow: (requirementId: string) => void;
  onAnswer: (requirementId: string, answer: Answer) => void;
}

/**
 * One criterion: what it says (label, the expression as a sentence), where it
 * was read (the verbatim quote), what the verdict is and why — down to the
 * engine's own working on request — what would settle it, and the vendor's
 * own answer. A row that does not count (awaiting review, or not applicable
 * to this bidder) says so in place of a verdict colour, and never looks like
 * a result.
 */
function RequirementCardView({
  requirement,
  answer,
  saving,
  active,
  onShow,
  onAnswer,
}: RequirementCardProps) {
  const t = useTranslations('webCompliance.requirement');
  const scanCheck = requirement.scanCheck ?? null;
  const enums = useTranslations('enums');
  const trace = useTranslations('webCompliance.trace');
  const locale = useLocale();
  const byAnswer = requirement.decidedBy === 'declaration';
  const counted = requirement.standing === 'counted';
  const notApplicable = requirement.standing === 'not_applicable';
  const [working, setWorking] = useState(false);
  const workingId = useId();
  const verdict = VERDICT_STYLES[requirement.verdict];
  return (
    <article
      aria-labelledby={`requirement-${requirement.id}`}
      className={cn(
        'bg-card relative flex flex-col gap-3 overflow-hidden rounded-lg border p-4 pl-5 shadow-xs transition-shadow duration-150',
        'before:absolute before:inset-y-0 before:left-0 before:w-1',
        counted ? verdict.edge : 'before:bg-border',
        active && 'ring-sky shadow-card ring-2',
      )}
    >
      <header className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <h4
            id={`requirement-${requirement.id}`}
            className="text-heading scroll-mt-20 text-sm leading-snug font-semibold"
          >
            {inLocale(requirement.labels, locale)}
          </h4>
          <div className="flex flex-wrap gap-1.5">
            <Badge variant={IMPORTANCE_BADGES[requirement.importance]} radius="full">
              {enums(`importance.${requirement.importance}`)}
            </Badge>
            {requirement.isMandatory ? (
              <Badge variant="outline" radius="full">
                {t('mandatory')}
              </Badge>
            ) : null}
            <Badge
              variant="outline"
              radius="full"
              className="text-muted-foreground font-mono"
              title={enums(`extractionLayer.${requirement.layer}`)}
            >
              {requirement.layer}
            </Badge>
            {requirement.reviewStatus === 'pending' ? (
              <Badge variant="warning-light" radius="full">
                {enums('reviewStatus.pending')}
              </Badge>
            ) : null}
            {requirement.isPrivate ? (
              <Badge variant="info-light" radius="full">
                <LockIcon aria-hidden="true" />
                {t('private')}
              </Badge>
            ) : null}
            {byAnswer ? (
              <Badge variant="secondary" radius="full">
                {t('selfDeclared')}
              </Badge>
            ) : null}
            {requirement.conflict ? (
              <Badge variant="warning-light" radius="full">
                {t('conflict')}
              </Badge>
            ) : null}
          </div>
        </div>
        {notApplicable ? (
          <Badge variant="outline" size="xl" radius="full">
            <CircleMinusIcon aria-hidden="true" className="size-3.5" />
            {enums('requirementStanding.not_applicable')}
          </Badge>
        ) : (
          <Badge variant={verdict.badge} size="xl" radius="full">
            <verdict.icon aria-hidden="true" className="size-3.5" />
            {enums(`verdict.${requirement.verdict}`)}
          </Badge>
        )}
      </header>
      <p className="text-sm leading-relaxed">{requirement.description}</p>
      {requirement.standing === 'awaiting_review' ? (
        <p className="text-muted-foreground text-xs">{t('awaitingReview')}</p>
      ) : null}
      {requirement.notApplicableReason === null ? null : (
        <p className="text-muted-foreground text-xs">
          {t('notApplicable', {
            reason: enums(`notApplicableReason.${requirement.notApplicableReason}`),
          })}
        </p>
      )}
      {requirement.appliesTo === 'single' ? null : (
        <p className="text-muted-foreground text-xs">
          {enums(`appliesTo.${requirement.appliesTo}`)}
        </p>
      )}
      <EvidenceQuote
        quote={requirement.evidenceQuote}
        fromDocument={requirement.sourceDocumentId !== null}
        onShow={() => {
          onShow(requirement.id);
        }}
        showing={active}
      />
      {scanCheck === null ? null : (
        <p
          className={
            scanCheck === 'differs'
              ? 'text-destructive text-xs font-medium'
              : 'text-muted-foreground text-xs'
          }
        >
          {t(SCAN_CHECK_MESSAGE[scanCheck])}
        </p>
      )}
      {requirement.verdict === 'unknown' && !notApplicable ? (
        <MissingInputs reason={requirement.unknownReason} missing={requirement.missing} />
      ) : null}
      {byAnswer && requirement.engineVerdict !== requirement.verdict ? (
        <p className="text-muted-foreground text-xs">
          {t('engineVerdict', { verdict: enums(`verdict.${requirement.engineVerdict}`) })}
        </p>
      ) : null}
      <div className="flex flex-col gap-2">
        <Button
          variant="link"
          size="sm"
          className="h-auto w-fit p-0 text-xs max-sm:min-h-11"
          aria-expanded={working}
          aria-controls={workingId}
          onClick={() => {
            setWorking((open) => !open);
          }}
        >
          {working ? trace('hide') : trace('show')}
          <ChevronDownIcon aria-hidden="true" className={cn('size-3.5', working && 'rotate-180')} />
        </Button>
        <div id={workingId} hidden={!working} className="bg-muted/40 rounded-md border px-3 py-2.5">
          {working ? <TraceTree trace={requirement.trace} /> : null}
        </div>
      </div>
      {notApplicable ? null : (
        <div className="border-t border-dashed pt-3">
          <DeclarationPanel
            requirement={requirement}
            answer={answer}
            saving={saving}
            onAnswer={(next) => {
              onAnswer(requirement.id, next);
            }}
          />
        </div>
      )}
    </article>
  );
}

export const RequirementCard = memo(RequirementCardView);
