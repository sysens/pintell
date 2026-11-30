import type { ExpertDirectoryCard } from '@pintell/contracts';
import { cn } from '@pintell/ui';
import { CheckIcon } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { Fragment, type ReactNode } from 'react';

import { ExternalLink } from '@/components/common/external-link';
import { Link } from '@/i18n/navigation';
import { inLocale } from '@/lib/compliance/localized';
import {
  EMPTY_EXPERT_QUERY,
  expertsHref,
  toggleExpertValue,
  type ExpertQuery,
  type ListFacet,
} from '@/lib/experts/filters';
import { formatNumber } from '@/lib/format/numbers';
import { routes } from '@/lib/routes';

import { ExpertAvatar } from './expert-avatar';

/** The facets a row lists, each a filter. */
type RowFacet = Extract<ListFacet, 'job' | 'language' | 'skill'>;

/** Values shown per line before "+N": enough to judge, few enough to keep the line short. */
const SHOWN: Readonly<Record<RowFacet, number>> = { job: 3, language: 3, skill: 5 };

interface Term {
  value: string;
  label: string;
}

/** A job, skill or language on the row: a plain link that switches that value as a directory filter. */
function FilterTerm({ facet, term, query }: { facet: RowFacet; term: Term; query: ExpertQuery }) {
  const t = useTranslations('webExperts.card');
  const active = query.lists[facet].includes(term.value);
  return (
    <Link
      href={expertsHref(toggleExpertValue(query, facet, term.value))}
      scroll={false}
      aria-current={active ? 'true' : undefined}
      aria-label={term.label.length > TERM_LABEL_MAX ? term.label : undefined}
      title={active ? t('removeFilter', { name: term.label }) : t('filterBy', { name: term.label })}
      className={cn(
        'focus-visible:ring-ring rounded-sm underline decoration-1 underline-offset-[5px] outline-none focus-visible:ring-2',
        active
          ? 'text-electric-foreground decoration-electric-foreground font-semibold'
          : 'text-foreground decoration-foreground/20 hover:decoration-foreground',
      )}
    >
      {active ? (
        <CheckIcon aria-hidden="true" className="mr-1 inline size-3.5 align-[-0.125em]" />
      ) : null}
      <TermLabel label={term.label} />
    </Link>
  );
}

/** Longer labels are cut here on screen; the link's name keeps all of it. */
const TERM_LABEL_MAX = 44;

/** A term's label as shown, cut at a word with an ellipsis when long (some job titles run to a sentence). */
function TermLabel({ label }: { label: string }) {
  if (label.length <= TERM_LABEL_MAX) {
    return label;
  }
  const cut = label.lastIndexOf(' ', TERM_LABEL_MAX);
  return (
    <>
      {label.slice(0, cut > TERM_LABEL_MAX / 2 ? cut : TERM_LABEL_MAX)}
      <span aria-hidden="true">…</span>
    </>
  );
}

/** One line of the row: the label in a fixed mono column, the values after it. */
function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-subgrid items-baseline gap-y-0.5 @md:col-span-2">
      <dt className="label-mono text-muted-foreground">{label}</dt>
      <dd className="min-w-0 text-sm leading-relaxed">{children}</dd>
    </div>
  );
}

/** The values of one facet, split by slashes, the rest summed up as "+N" with their names on hover. */
function FilterTerms({
  facet,
  terms,
  query,
}: {
  facet: RowFacet;
  terms: readonly Term[];
  query: ExpertQuery;
}) {
  const t = useTranslations('webExperts.card');
  const shown = terms.slice(0, SHOWN[facet]);
  const rest = terms.slice(SHOWN[facet]);
  return (
    <>
      {shown.map((term, index) => (
        <Fragment key={term.value}>
          {index === 0 ? null : <Slash />}
          <FilterTerm facet={facet} term={term} query={query} />
        </Fragment>
      ))}
      {rest.length === 0 ? null : (
        <>
          <Slash />
          <span className="text-muted-foreground" title={rest.map((term) => term.label).join(', ')}>
            {t('more', { count: rest.length })}
          </span>
        </>
      )}
    </>
  );
}

function Slash() {
  return (
    <span aria-hidden="true" className="text-muted-foreground/50 px-1.5">
      /
    </span>
  );
}

/**
 * One person from the directory as a compact row under a rule, showing what a
 * vendor checks first (legacy L-55): the current job and roles beside the
 * name, the years of experience set large on the right, then one line each
 * for jobs, languages, skills and the highest degree. Every job, skill and
 * language is a filter. A suggestion of who might fill a position, never a
 * claim about a tender; used by the directory and the tender panels (where the
 * filters start from an empty directory).
 */
export function ExpertCard({
  expert,
  query = EMPTY_EXPERT_QUERY,
  headingLevel = 3,
}: {
  expert: ExpertDirectoryCard;
  query?: ExpertQuery;
  headingLevel?: 3 | 4;
}) {
  const t = useTranslations('webExperts.card');
  const enums = useTranslations('enums');
  const locale = useLocale();
  const Heading = headingLevel === 3 ? 'h3' : 'h4';
  const latest = expert.latestJob;
  const degree = expert.degree;
  const roles = [
    ...expert.roles.slice(0, 3).map((role) => inLocale(role.name, locale)),
    ...(expert.category === null ? [] : [expert.category.name]),
  ];
  const languages = expert.languages.map((row) => ({
    value: row.language.id,
    label: [
      row.language.name,
      row.level,
      row.proficiency === null ? null : enums(`languageProficiency.${row.proficiency}`),
    ]
      .filter((part) => part !== null)
      .join(' · '),
  }));
  const hasFacts =
    expert.jobs.length + expert.languages.length + expert.skills.length > 0 || degree !== null;
  return (
    <article className="@container border-b py-4">
      <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-3 @lg:grid-cols-[auto_minmax(0,1fr)_auto]">
        <ExpertAvatar name={expert.fullName} photoUrl={expert.photoUrl} size="md" />
        <div className="flex min-w-0 flex-col gap-1">
          <Heading className="text-display text-heading text-[0.9375rem] leading-tight">
            <Link
              href={`${routes.experts}/${encodeURIComponent(expert.id)}`}
              className="focus-visible:ring-ring rounded-sm underline-offset-4 outline-none hover:underline focus-visible:ring-2"
            >
              {expert.fullName}
            </Link>
          </Heading>
          {latest === null ? null : (
            <p className="text-foreground text-sm">
              {t(latest.ongoing ? 'currentJob' : 'latestJob', {
                job: [latest.jobTitle?.name, latest.company?.name, latest.region?.name]
                  .filter((part) => part !== undefined)
                  .join(' · '),
              })}
            </p>
          )}
          {roles.length === 0 ? null : (
            <p className="label-mono text-signal-foreground">{roles.join(' / ')}</p>
          )}
          {expert.briefInfo === null ? null : (
            <p className="text-muted-foreground line-clamp-1 text-xs">{expert.briefInfo}</p>
          )}
        </div>
        {expert.experienceYears === null && expert.linkedinUrl === null ? null : (
          <div className="col-start-2 flex flex-wrap items-baseline gap-x-4 gap-y-1 @lg:col-start-3 @lg:row-start-1 @lg:flex-col @lg:items-end @lg:text-right">
            {expert.experienceYears === null ? null : (
              <p className="flex items-baseline gap-2 @lg:flex-col @lg:items-end @lg:gap-1">
                <span className="text-display text-heading text-2xl leading-none tabular-nums">
                  {formatNumber(expert.experienceYears, locale)}
                </span>
                <span className="label-mono text-muted-foreground @lg:max-w-32">
                  {t('experience', { count: expert.experienceYears })}
                </span>
              </p>
            )}
            {expert.linkedinUrl === null ? null : (
              <ExternalLink
                href={expert.linkedinUrl}
                className="label-mono text-heading font-medium @lg:mt-2"
              >
                {t('linkedin')}
              </ExternalLink>
            )}
          </div>
        )}
        {hasFacts ? (
          <dl className="col-span-2 grid gap-x-5 gap-y-1.5 border-t border-dashed pt-3 @md:grid-cols-[7.5rem_minmax(0,1fr)] @lg:col-start-2">
            {expert.jobs.length === 0 ? null : (
              <Fact label={t('jobs')}>
                <FilterTerms
                  facet="job"
                  terms={expert.jobs.map((job) => ({ value: job.id, label: job.name }))}
                  query={query}
                />
              </Fact>
            )}
            {languages.length === 0 ? null : (
              <Fact label={t('languages')}>
                <FilterTerms facet="language" terms={languages} query={query} />
              </Fact>
            )}
            {expert.skills.length === 0 ? null : (
              <Fact label={t('skills')}>
                <FilterTerms
                  facet="skill"
                  terms={expert.skills.map((skill) => ({ value: skill.id, label: skill.name }))}
                  query={query}
                />
              </Fact>
            )}
            {degree === null ? null : (
              <Fact label={t('degree')}>
                {[
                  degree.degree === null ? null : enums(`degree.${degree.degree}`),
                  degree.fieldOfStudy,
                  degree.institution?.name ?? null,
                ]
                  .filter((part) => part !== null)
                  .join(', ')}
              </Fact>
            )}
          </dl>
        ) : null}
      </div>
    </article>
  );
}
