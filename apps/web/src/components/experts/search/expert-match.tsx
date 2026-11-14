import type { ExpertMatch, MatchOutcome } from '@pintell/contracts';
import { Badge, type BadgeVariant } from '@pintell/ui';
import { CheckIcon, MinusIcon, XIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { ExternalLink } from '@/components/common/external-link';
import { Link } from '@/i18n/navigation';
import { routes } from '@/lib/routes';

import { ExpertAvatar } from '../expert-avatar';

const OUTCOME_VARIANT: Readonly<Record<MatchOutcome, BadgeVariant>> = {
  met: 'success-light',
  unmet: 'destructive-light',
  unknown: 'outline',
};

const OUTCOME_ICON = { met: CheckIcon, unmet: XIcon, unknown: MinusIcon } as const;

/**
 * One directory expert held against one position: who they are, how much of
 * what the position asks their profile shows, and each thing that was checked.
 * The score is only shown when something could be checked — an expert known
 * by their category alone is a suggestion, not a 0% fit.
 */
export function ExpertMatchRow({ match }: { match: ExpertMatch }) {
  const t = useTranslations('webExperts.search.match');
  const card = useTranslations('webExperts.card');
  const { expert } = match;
  const latest = expert.latestJob;
  const headline =
    expert.briefInfo ??
    [latest?.jobTitle?.name, latest?.company?.name]
      .filter((part) => part !== undefined)
      .join(' · ');
  // The category is why the expert is in the list at all; it says nothing more per person.
  const checked = match.factors.filter((entry) => entry.factor !== 'seat');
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
          {match.coverage === 0 ? (
            <Badge variant="outline" title={t('unconfirmedHint')}>
              {t('unconfirmed')}
            </Badge>
          ) : (
            <Badge variant={match.score >= 50 ? 'success-light' : 'warning-light'} size="lg">
              {t('score', { score: match.score })}
            </Badge>
          )}
        </div>
        <ul className="flex flex-wrap gap-1.5">
          {checked.map(({ factor, outcome }) => {
            const Icon = OUTCOME_ICON[outcome];
            return (
              <li key={factor}>
                <Badge variant={OUTCOME_VARIANT[outcome]}>
                  <Icon aria-hidden="true" />
                  {t(`outcome.${outcome}`, { factor: t(`factor.${factor}`) })}
                </Badge>
              </li>
            );
          })}
          {expert.experienceYears === null ? null : (
            <li>
              <Badge variant="invert-light">{t('years', { count: expert.experienceYears })}</Badge>
            </li>
          )}
        </ul>
        {expert.linkedinUrl === null ? null : (
          <ExternalLink href={expert.linkedinUrl} className="w-fit text-xs">
            {card('linkedin')}
          </ExternalLink>
        )}
      </div>
    </article>
  );
}
