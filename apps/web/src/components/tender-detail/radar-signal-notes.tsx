import type { RadarCode, RadarFact, RadarRule, RadarSeverity } from '@pintell/contracts';
import type { AppMessages } from '@pintell/i18n';
import { ChevronRightIcon, ExternalLinkIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';

import { MarkedQuote, SOURCE_LINK } from './radar-evidence';

type ActionCode = keyof AppMessages['webTenders']['radarGuide']['action'];

/** Checks with a step of the reader's own besides the question for the buyer (TenderRadar's advice). */
const ACTIONS: ReadonlySet<RadarCode> = new Set<ActionCode>([
  'submission_period',
  'deadline_text',
  'reference_text',
  'contact_email_text',
  'webmail_contact',
  'amendment',
  'retender',
  'restrictive_criteria',
  'single_bid',
  'mass_rejection',
  'mass_rejection_share',
  'sanctioned_participant',
  'sanctioned_participants',
  'supplier_concentration',
  'short_submission_share',
  'award_anomalies',
  'isr_rating',
  'disbursement_lag',
  'closing_extension',
  'idle_financing',
  'team_lead_change',
  'inspection_panel',
]);

/** Whether the check has a step of the reader's own (the report says it too). */
export function hasAction(code: RadarCode): code is ActionCode {
  return ACTIONS.has(code);
}

export const FOLD_SUMMARY =
  'text-muted-foreground hover:text-foreground focus-visible:ring-ring inline-flex min-h-11 cursor-pointer list-none items-center gap-1 rounded-sm text-xs font-semibold outline-none focus-visible:ring-2 sm:min-h-0 [&::-webkit-details-marker]:hidden';

/** One folded line under a signal: its label, then what it opens. */
export function RadarFold({ label, children }: { label: ReactNode; children: ReactNode }) {
  return (
    <details className="group">
      <summary className={FOLD_SUMMARY}>
        <ChevronRightIcon
          aria-hidden="true"
          className="size-3.5 transition-transform duration-150 group-open:rotate-90"
        />
        {label}
      </summary>
      {children}
    </details>
  );
}

/**
 * The Bank rule the check measures against, verbatim (source text, never
 * translated), with its governing words marked and the Regulations one click
 * away. A notice citing an older edition is told its paragraphs may differ.
 */
export function BankRule({
  rule,
  citedEdition,
}: {
  rule: RadarRule;
  /** `checked.citedEdition`: set on a notice citing an edition older than the rule's. */
  citedEdition: RadarFact | undefined;
}) {
  const t = useTranslations('webTenders.radarGuide.rule');
  return (
    <RadarFold label={t('title', { paragraph: rule.paragraph })}>
      <figure className="flex flex-col gap-1 pt-2">
        <MarkedQuote quote={rule.quote} highlights={rule.highlights} lang="en" />
        <figcaption className="text-muted-foreground flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
          <span lang="en">{rule.title}</span>
          <a href={rule.url} target="_blank" rel="noopener noreferrer" className={SOURCE_LINK}>
            {t('open')}
            <ExternalLinkIcon aria-hidden="true" className="size-3" />
          </a>
        </figcaption>
        {typeof citedEdition === 'number' && citedEdition < rule.edition ? (
          <p className="text-warning-foreground text-xs font-medium">
            {t('olderEdition', { edition: citedEdition })}
          </p>
        ) : null}
      </figure>
    </RadarFold>
  );
}

/** The thresholds that give this check its levels, by the radar's own rules. */
export function LevelWhy({ code, severity }: { code: RadarCode; severity: RadarSeverity }) {
  const t = useTranslations('webTenders.radarGuide');
  const levels = useTranslations('webTenders.radarLevels');
  const enums = useTranslations('enums');
  return (
    <RadarFold label={t('why', { level: enums(`radarSeverity.${severity}`) })}>
      <p className="text-muted-foreground pt-1.5 text-xs leading-relaxed">{levels(code)}</p>
    </RadarFold>
  );
}

/** What the reader can do: their own step where one is known, then the question for the buyer. */
export function WhatToDo({ code }: { code: RadarCode }) {
  const t = useTranslations('webTenders.radarGuide');
  const questions = useTranslations('webCompliance.decision.radar.question');
  return (
    <p className="text-xs leading-relaxed">
      <span className="text-heading font-semibold">{t('whatToDo')}: </span>
      {hasAction(code) ? `${t(`action.${code}`)} ` : null}
      {t('ask', { question: questions(code) })}
    </p>
  );
}
