import type { ExpertEvidence, MatchOutcome } from '@pintell/contracts';
import { Badge, type BadgeVariant } from '@pintell/ui';
import { useTranslations } from 'next-intl';

const OUTCOME_VARIANT: Readonly<Record<MatchOutcome, BadgeVariant>> = {
  met: 'success-light',
  partial: 'warning-light',
  unmet: 'destructive-light',
  unknown: 'outline',
};

/**
 * What a model found in one profile for each requirement of the position:
 * the outcome, the words of the profile it rests on, and why. Every quote
 * shown was found in the profile word for word; a claim without one is shown
 * as not stated.
 */
export function MatchEvidence({ evidence }: { evidence: ExpertEvidence }) {
  const t = useTranslations('webExperts.search.evidence');
  return (
    <details className="text-xs">
      <summary className="text-muted-foreground hover:text-foreground w-fit cursor-pointer">
        {t('details')}
      </summary>
      <ul className="mt-1.5 flex flex-col gap-2">
        {evidence.items.map((item) => (
          <li key={item.requirement} className="flex flex-col gap-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-foreground font-medium">
                {t(`requirement.${item.requirement}`)}
              </span>
              <Badge variant={OUTCOME_VARIANT[item.outcome]}>{t(`outcome.${item.outcome}`)}</Badge>
            </div>
            {item.quote === null ? null : (
              <blockquote className="border-sky bg-muted/40 text-foreground rounded-r-md border-l-2 px-2.5 py-1.5 leading-relaxed">
                {item.quote}
              </blockquote>
            )}
            {item.reason === '' ? null : <p className="text-muted-foreground">{item.reason}</p>}
          </li>
        ))}
      </ul>
    </details>
  );
}
