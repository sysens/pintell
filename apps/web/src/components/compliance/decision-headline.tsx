'use client';

import type { Recommendation, TierCounts } from '@pintell/contracts';
import { Alert, AlertDescription, AlertTitle, type AlertVariant } from '@pintell/ui';
import {
  BanIcon,
  CalendarX2Icon,
  HandshakeIcon,
  MessageCircleQuestionMarkIcon,
  SendIcon,
  UserRoundPenIcon,
  type LucideIcon,
} from 'lucide-react';
import { useTranslations } from 'next-intl';

interface Tone {
  icon: LucideIcon;
  variant: AlertVariant;
}

/**
 * One look per piece of advice. Only `do_not_submit` is destructive: a JV or
 * a missing fact is work to do, not a refusal, and a closed tender is a fact.
 */
const TONES: Readonly<Record<Recommendation, Tone>> = {
  submit: { icon: SendIcon, variant: 'success' },
  complete_profile: { icon: UserRoundPenIcon, variant: 'warning' },
  clarify: { icon: MessageCircleQuestionMarkIcon, variant: 'warning' },
  consider_jv: { icon: HandshakeIcon, variant: 'warning' },
  do_not_submit: { icon: BanIcon, variant: 'destructive' },
  closed: { icon: CalendarX2Icon, variant: 'default' },
};

/**
 * The advice in one line and why, with the coverage of the minimum criteria
 * under it (M3 §4: "1/4 minimum criteria confirmed") — never a probability.
 * When the radar's questions are what hold a "submit" back, the why says so.
 */
export function DecisionHeadline({
  recommendation,
  minimum,
  radarHolds = false,
}: {
  recommendation: Recommendation;
  minimum: TierCounts;
  radarHolds?: boolean;
}) {
  const t = useTranslations('webCompliance.decision');
  const labels = useTranslations('enums.recommendation');
  const tone = TONES[recommendation];
  return (
    <Alert variant={tone.variant} aria-live="polite">
      <tone.icon aria-hidden="true" />
      <AlertTitle className="line-clamp-none">
        <span className="sr-only">{t('recommendation')}: </span>
        {labels(recommendation)}
      </AlertTitle>
      <AlertDescription className="flex flex-col gap-1.5">
        <p>{radarHolds ? t('radar.advice') : t(`advice.${recommendation}`)}</p>
        {minimum.total > 0 ? (
          <p className="text-foreground text-xs font-semibold tabular-nums">
            {t('minimumLine', { satisfied: minimum.satisfied, total: minimum.total })}
          </p>
        ) : null}
      </AlertDescription>
    </Alert>
  );
}
