import type { ExpertMatch, MatchFactor, MatchFactorResult, MatchOutcome } from '@pintell/contracts';
import { Badge, type BadgeVariant } from '@pintell/ui';
import { CheckIcon, ContrastIcon, MinusIcon, XIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { ExternalLink } from '@/components/common/external-link';
import { Link } from '@/i18n/navigation';
import { routes } from '@/lib/routes';

import { ExpertAvatar } from '../expert-avatar';
import { MatchEvidence } from './match-evidence';

const OUTCOME_VARIANT: Readonly<Record<MatchOutcome, BadgeVariant>> = {
  met: 'success-light',
  partial: 'warning-light',
  unmet: 'destructive-light',
  unknown: 'outline',
};

const OUTCOME_ICON = {
  met: CheckIcon,
  partial: ContrastIcon,
  unmet: XIcon,
  unknown: MinusIcon,
} as const;

/** The factors a profile is held against in years; the others that carry a number count assignments. */
const IN_YEARS: ReadonlySet<MatchFactor> = new Set(['experience', 'specific']);

/**
 * What one checked factor says: the years or assignments the profile shows
 * beside the ones asked where both are known, the outcome in words otherwise.
 */
function useFactorLabel(): (entry: MatchFactorResult) => string {
  const t = useTranslations('webExperts.search.match');
  return (entry) => {
    const name = t(`factor.${entry.factor}`);
    const factor = entry.preferred ? t('preferred', { factor: name }) : name;
    if (entry.held !== null && entry.asked !== null) {
      return t(IN_YEARS.has(entry.factor) ? 'measure.years' : 'measure.count', {
        factor,
        held: entry.held,
        asked: entry.asked,
      });
    }
    return t(`outcome.${entry.outcome}`, { factor });
  };
}

/**
 * One directory expert held against one position: who they are, how much of
 * what the position asks their profile shows, and each thing that was checked
 * (hovering one shows the words of the profile it rests on). The score is
 * only shown when something could be checked — an expert known by their
 * category alone is a suggestion, not a 0% fit — and it says how much of the
 * ask it speaks for.
 */
export function ExpertMatchRow({ match }: { match: ExpertMatch }) {
  const t = useTranslations('webExperts.search.match');
  const ai = useTranslations('webExperts.search.evidence');
  const card = useTranslations('webExperts.card');
  const label = useFactorLabel();
  const { expert, evidence } = match;
  const latest = expert.latestJob;
  const headline =
    expert.briefInfo ??
    [latest?.jobTitle?.name, latest?.company?.name]
      .filter((part) => part !== undefined)
      .join(' · ');
  // The category is why the expert is in the list at all; it says nothing more per person.
  const checked = match.factors.filter((entry) => entry.factor !== 'seat');
  // A career or a degree shown short of what is required: the score is capped, and says so.
  const gap = checked.some(
    (entry) => !entry.preferred && entry.outcome === 'unmet' && entry.factor !== 'title',
  );
  const yearsShown = checked.some((entry) => entry.factor === 'experience' && entry.held !== null);
  return (
    <article className="bg-card flex gap-3 rounded-md border p-3">
      <ExpertAvatar name={expert.fullName} photoUrl={expert.photoUrl} size="md" />
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
          <div className="flex min-w-0 flex-col">
            <h4 className="text-heading text-sm leading-snug font-semibold">
              <Link
                href={`${routes.experts}/${encodeURIComponent(expert.id)}`}
                className="focus-visible:ring-ring rounded-sm outline-none hover:underline focus-visible:ring-2"
              >
                {expert.fullName}
              </Link>
            </h4>
            {headline === '' ? null : (
              <p className="text-muted-foreground line-clamp-2 text-xs">{headline}</p>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {match.coverage === 0 ? (
              <Badge variant="outline" title={t('unconfirmedHint')}>
                {t('unconfirmed')}
              </Badge>
            ) : (
              <Badge
                variant={match.score >= 50 && !gap ? 'success-light' : 'warning-light'}
                size="lg"
                title={gap ? t('gapHint') : undefined}
              >
                {t('score', { score: match.score })}
              </Badge>
            )}
            {evidence === null ? null : (
              <Badge
                variant={evidence.score >= 60 ? 'primary-light' : 'outline'}
                size="lg"
                title={ai('scoreHint')}
              >
                {ai('score', { score: evidence.score })}
              </Badge>
            )}
          </div>
        </div>
        <ul className="flex flex-wrap gap-1.5">
          {checked.map((entry) => {
            const Icon = OUTCOME_ICON[entry.outcome];
            return (
              <li key={`${entry.factor}-${entry.preferred ? 'preferred' : 'required'}`}>
                <Badge variant={OUTCOME_VARIANT[entry.outcome]} title={entry.evidence ?? undefined}>
                  <Icon aria-hidden="true" />
                  {label(entry)}
                </Badge>
              </li>
            );
          })}
          {expert.experienceYears === null || yearsShown ? null : (
            <li>
              <Badge variant="invert-light">{t('years', { count: expert.experienceYears })}</Badge>
            </li>
          )}
        </ul>
        {match.coverage === 0 ? null : (
          <p className="text-muted-foreground text-xs">
            {t('coverage', { percent: Math.round(match.coverage * 100) })}
          </p>
        )}
        {evidence === null ? null : <MatchEvidence evidence={evidence} />}
        {expert.linkedinUrl === null ? null : (
          <ExternalLink href={expert.linkedinUrl} className="w-fit text-xs">
            {card('linkedin')}
          </ExternalLink>
        )}
      </div>
    </article>
  );
}
