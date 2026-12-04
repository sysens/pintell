import type { ExpertSearchPosition, ScanCheck } from '@pintell/contracts';
import { Badge } from '@pintell/ui';
import { useLocale, useTranslations } from 'next-intl';
import type { ReactNode } from 'react';

import { Link } from '@/i18n/navigation';
import { inLocale } from '@/lib/compliance/localized';
import { EMPTY_EXPERT_QUERY, EMPTY_LISTS, expertsHref } from '@/lib/experts/filters';

import { EvidenceCheck } from './evidence-check';
import { ExpertMatchRow } from './expert-match';
import { RequirementsConfirmation } from './requirements-confirmation';

/** What a position says of the second reading of its scan, by what that reading found. */
const SCAN_CHECK_MESSAGE = {
  confirmed: 'scanConfirmed',
  differs: 'scanDiffers',
  unchecked: 'scanUnchecked',
} as const satisfies Record<ScanCheck, string>;

function Requirement({ term, children }: { term: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <dt className="text-muted-foreground text-xs font-semibold tracking-[0.04em] uppercase">
        {term}
      </dt>
      <dd className="text-foreground text-sm">{children}</dd>
    </div>
  );
}

/** The years and similar assignments a position asks for, as one line. */
function useExperienceLine(position: ExpertSearchPosition): string | null {
  const t = useTranslations('webExperts.search.position');
  const parts = [
    position.generalExperienceYears === null
      ? null
      : t('generalYears', { years: position.generalExperienceYears }),
    position.specificExperienceYears === null
      ? null
      : t('specificYears', { years: position.specificExperienceYears }),
    position.similarAssignments === null
      ? null
      : position.similarAssignmentYears === null
        ? t('similar', { count: position.similarAssignments })
        : t('similarEach', {
            count: position.similarAssignments,
            years: position.similarAssignmentYears,
          }),
  ].filter((part) => part !== null);
  return parts.length === 0 ? null : parts.join(' · ');
}

/**
 * One position a tender document asks for: what the document says of it (its
 * code, points, person-months and requirements, with the sentence it was read
 * from) and the directory experts who fit it best.
 */
export function SearchPosition({
  searchId,
  position,
}: {
  searchId: string;
  position: ExpertSearchPosition;
}) {
  const t = useTranslations('webExperts.search.position');
  const locale = useLocale();
  const experience = useExperienceLine(position);
  const { seat } = position;
  // The structured education and languages say what `minimumQualifications` would repeat.
  const qualifications =
    position.education === null && experience === null ? position.minimumQualifications : null;
  return (
    <article className="bg-card text-card-foreground flex flex-col gap-4 rounded-lg border p-4 sm:p-5">
      <header className="flex flex-col gap-2">
        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
          {position.code === null ? null : (
            <span className="text-muted-foreground font-mono text-xs">{position.code}</span>
          )}
          <h3 className="text-heading text-base leading-snug font-bold">{position.title}</h3>
          {position.count > 1 ? (
            <span className="text-muted-foreground text-sm">
              {t('count', { count: position.count })}
            </span>
          ) : null}
        </div>
        <div className="flex flex-wrap gap-1.5">
          {position.isKeyExpert === null ? null : (
            <Badge variant={position.isKeyExpert ? 'primary-light' : 'outline'}>
              {t(position.isKeyExpert ? 'key' : 'nonKey')}
            </Badge>
          )}
          {position.isTeamLeader ? <Badge variant="info-light">{t('leader')}</Badge> : null}
          {position.expertOrigin === null ? null : (
            <Badge variant="outline">{t(position.expertOrigin)}</Badge>
          )}
          {position.maxPoints === null ? null : (
            <Badge variant="success-light">{t('points', { points: position.maxPoints })}</Badge>
          )}
          {position.personMonths === null ? null : (
            <Badge variant="invert-light">
              {t('personMonths', { months: position.personMonths })}
            </Badge>
          )}
          {position.staffGroup === null ? null : (
            <Badge variant="outline">{position.staffGroup}</Badge>
          )}
        </div>
      </header>
      <section aria-label={t('requirements')} className="flex flex-col gap-3">
        <dl className="grid gap-x-6 gap-y-3 md:grid-cols-2">
          {experience === null ? null : (
            <Requirement term={t('experience')}>{experience}</Requirement>
          )}
          {position.education === null ? null : (
            <Requirement term={t('education')}>{position.education}</Requirement>
          )}
          {position.specificExperience === null ? null : (
            <Requirement term={t('specificExperience')}>{position.specificExperience}</Requirement>
          )}
          {position.languageRequirements === null ? null : (
            <Requirement term={t('languages')}>{position.languageRequirements}</Requirement>
          )}
          {qualifications === null ? null : (
            <Requirement term={t('qualifications')}>{qualifications}</Requirement>
          )}
        </dl>
        {position.scanCheck === null ? null : (
          <p
            className={
              position.scanCheck === 'differs'
                ? 'text-destructive text-xs font-medium'
                : 'text-muted-foreground text-xs'
            }
          >
            {t(SCAN_CHECK_MESSAGE[position.scanCheck])}
          </p>
        )}
        <details className="text-xs">
          <summary className="text-muted-foreground hover:text-foreground w-fit cursor-pointer">
            {t('quote')}
          </summary>
          <blockquote className="border-sky bg-muted/40 text-foreground mt-1.5 rounded-r-md border-l-2 px-3 py-2 text-[0.8125rem] leading-relaxed whitespace-pre-line">
            {position.evidenceQuote}
          </blockquote>
        </details>
        <RequirementsConfirmation searchId={searchId} position={position} />
      </section>
      <section className="flex flex-col gap-2.5 border-t pt-4">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
          <h4 className="text-heading text-sm font-semibold">{t('matches')}</h4>
          {seat === null ? null : (
            <p className="text-muted-foreground text-xs">
              {t('seat', { seat: inLocale(seat.name, locale) })}
              {' · '}
              {t('candidates', { count: position.candidates })}
              {' · '}
              <Link
                href={expertsHref({
                  ...EMPTY_EXPERT_QUERY,
                  lists: { ...EMPTY_LISTS, category: [seat.id] },
                })}
                className="text-foreground font-medium underline-offset-2 hover:underline"
              >
                {t('browse')}
              </Link>
            </p>
          )}
        </div>
        {seat === null ? (
          <p className="text-muted-foreground text-sm">{t('noSeat')}</p>
        ) : position.matches.length === 0 ? (
          <p className="text-muted-foreground text-sm">{t('noMatches')}</p>
        ) : (
          <>
            <EvidenceCheck
              searchId={searchId}
              positionId={position.id}
              check={position.evidenceCheck}
              unchecked={position.matches.filter((match) => match.evidence === null).length}
            />
            <ul className="grid gap-2 xl:grid-cols-2">
              {position.matches.map((match) => (
                <li key={match.expert.id}>
                  <ExpertMatchRow match={match} />
                </li>
              ))}
            </ul>
          </>
        )}
      </section>
    </article>
  );
}
