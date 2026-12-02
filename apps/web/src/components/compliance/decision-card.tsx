'use client';

import type { Assessment, DecisionCard as Decision } from '@pintell/contracts';
import { InfoIcon, ScaleIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';

import { PanelFrame } from '@/components/tender-detail/panel-frame';

import { DecisionCoverage } from './decision-coverage';
import { DecisionGates } from './decision-gates';
import { DecisionHeadline } from './decision-headline';
import { DecisionLists } from './decision-lists';
import { DecisionRadarSection } from './decision-radar';
import { TenderRules } from './tender-rules';

export interface DecisionCardProps {
  decision: Decision;
  /** The assessment's requirements, to name the ones the lists point at. */
  groups: Assessment['groups'];
  /** The tender's risk-signals block, where the radar's evidence is. */
  radarHref: string;
  /** What can settle the listed criteria from here (the AI similarity check), after the lists. */
  children?: ReactNode;
}

/**
 * The decision card (M3 §4): what to do and why, the gates code checked, how
 * much of each tier of criteria is met, what to fix, prove or ask, what the
 * risk radar asks of the buyer, and the tender's own rules — then the
 * disclaimer, since the card informs a decision the firm makes and answers for.
 */
export function DecisionCard({ decision, groups, radarHref, children }: DecisionCardProps) {
  const t = useTranslations('webCompliance.decision');
  return (
    <PanelFrame
      title={t('title')}
      icon={<ScaleIcon aria-hidden="true" />}
      panelClassName="flex flex-col gap-5"
    >
      <DecisionHeadline
        recommendation={decision.recommendation}
        minimum={decision.minimum}
        radarHolds={decision.radar?.state === 'ready' && decision.radar.holdsSubmit}
      />
      <DecisionGates gates={decision.gates} />
      <DecisionCoverage decision={decision} />
      <DecisionLists decision={decision} groups={groups} />
      <DecisionRadarSection radar={decision.radar} radarHref={radarHref} />
      {children}
      {decision.tenderRules === null ? null : <TenderRules rules={decision.tenderRules} />}
      <p className="text-muted-foreground flex items-start gap-1.5 border-t pt-3 text-xs leading-relaxed">
        <InfoIcon aria-hidden="true" className="mt-px size-3.5 shrink-0" />
        {t('disclaimer')}
      </p>
    </PanelFrame>
  );
}
