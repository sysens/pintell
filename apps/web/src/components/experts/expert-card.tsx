import type { ExpertDirectoryCard } from '@pintell/contracts';
import { Badge, cn } from '@pintell/ui';
import { BriefcaseIcon, CheckIcon } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import type { ReactNode } from 'react';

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
import { routes } from '@/lib/routes';

import { ExpertAvatar } from './expert-avatar';

/** Skills shown before "+N more": enough to judge, few enough to scan (legacy). */
const SKILLS_SHOWN = 8;

/** A job, skill or language on the card: a link that switches that value as a directory filter. */
function FilterTag({
  facet,
  value,
  label,
  query,
}: {
  facet: ListFacet;
  value: string;
  label: string;
  query: ExpertQuery;
}) {
  const t = useTranslations('webExperts.card');
  const active = query.lists[facet].includes(value);
  return (
    <Link
      href={expertsHref(toggleExpertValue(query, facet, value))}
      scroll={false}
      aria-current={active ? 'true' : undefined}
      title={active ? t('removeFilter', { name: label }) : t('filterBy', { name: label })}
      className={cn(
        'focus-visible:ring-ring inline-flex min-h-7 items-center gap-1 rounded-sm border px-2 text-xs font-medium transition-colors duration-150 outline-none focus-visible:ring-2',
        active
          ? 'border-primary bg-primary text-primary-foreground'
          : 'bg-background text-foreground hover:border-foreground/40',
      )}
    >
      {active ? <CheckIcon aria-hidden="true" className="size-3" /> : null}
      {label}
    </Link>
  );
}

function Fact({
  term,
  wide = false,
  children,
}: {
  term: string;
  wide?: boolean;
  children: ReactNode;
}) {
  return (
    <div className={cn('flex min-w-0 flex-col gap-1.5', wide && 'md:col-span-2')}>
      <dt className="text-muted-foreground text-xs font-semibold tracking-[0.04em] uppercase">
        {term}
      </dt>
      <dd className="flex min-w-0 flex-wrap items-center gap-1.5">{children}</dd>
    </div>
  );
}

/**
 * One person from the directory, showing what a vendor checks first (legacy
 * L-55): latest job, jobs, skills, languages, highest degree and LinkedIn.
 * Every job, skill and language is a filter. A suggestion of who might fill a
 * position, never a claim about a tender; used by the directory and the
 * tender panels (where the filters start from an empty directory).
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
  return (
    <article className="bg-card text-card-foreground hover:border-border-strong flex gap-4 rounded-lg border p-4 transition-colors duration-150">
      <ExpertAvatar name={expert.fullName} photoUrl={expert.photoUrl} />
      <div className="flex min-w-0 flex-1 flex-col gap-3">
        <div className="flex flex-col gap-1">
          <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1.5">
            <Heading className="text-heading text-[0.9375rem] leading-snug font-semibold">
              <Link
                href={`${routes.experts}/${encodeURIComponent(expert.id)}`}
                className="focus-visible:ring-ring rounded-sm outline-none hover:underline focus-visible:ring-2"
              >
                {expert.fullName}
              </Link>
            </Heading>
            {expert.experienceYears === null ? null : (
              <Badge variant="primary-light" size="lg">
                <BriefcaseIcon aria-hidden="true" />
                {t('years', { count: expert.experienceYears })}
              </Badge>
            )}
          </div>
          {latest === null ? null : (
            <p className="text-foreground text-sm">
              {t(latest.ongoing ? 'currentJob' : 'latestJob', {
                job: [latest.jobTitle?.name, latest.company?.name, latest.region?.name]
                  .filter((part) => part !== undefined)
                  .join(' · '),
              })}
            </p>
          )}
          {expert.briefInfo === null ? null : (
            <p className="text-muted-foreground line-clamp-2 text-xs">{expert.briefInfo}</p>
          )}
        </div>
        {expert.roles.length === 0 && expert.category === null ? null : (
          <div className="flex flex-wrap gap-1.5">
            {expert.roles.slice(0, 3).map((role) => (
              <Badge key={role.slug} variant="invert-light">
                {inLocale(role.name, locale)}
              </Badge>
            ))}
            {expert.category === null ? null : (
              <Badge variant="outline">{expert.category.name}</Badge>
            )}
          </div>
        )}
        <dl className="grid gap-x-6 gap-y-3 md:grid-cols-2">
          {expert.jobs.length === 0 ? null : (
            <Fact term={t('jobs')}>
              {expert.jobs.map((job) => (
                <FilterTag key={job.id} facet="job" value={job.id} label={job.name} query={query} />
              ))}
            </Fact>
          )}
          {expert.languages.length === 0 ? null : (
            <Fact term={t('languages')}>
              {expert.languages.map((row) => (
                <FilterTag
                  key={row.language.id}
                  facet="language"
                  value={row.language.id}
                  label={[
                    row.language.name,
                    row.level,
                    row.proficiency === null
                      ? null
                      : enums(`languageProficiency.${row.proficiency}`),
                  ]
                    .filter((part) => part !== null)
                    .join(' · ')}
                  query={query}
                />
              ))}
            </Fact>
          )}
          {expert.skills.length === 0 ? null : (
            <Fact term={t('skills')} wide>
              {expert.skills.slice(0, SKILLS_SHOWN).map((skill) => (
                <FilterTag
                  key={skill.id}
                  facet="skill"
                  value={skill.id}
                  label={skill.name}
                  query={query}
                />
              ))}
              {expert.skills.length > SKILLS_SHOWN ? (
                <span
                  className="text-muted-foreground text-xs"
                  title={expert.skills
                    .slice(SKILLS_SHOWN)
                    .map((skill) => skill.name)
                    .join(', ')}
                >
                  {t('moreSkills', { count: expert.skills.length - SKILLS_SHOWN })}
                </span>
              ) : null}
            </Fact>
          )}
          {degree === null ? null : (
            <Fact term={t('degree')} wide>
              <span className="text-sm">
                {[
                  degree.degree === null ? null : enums(`degree.${degree.degree}`),
                  degree.fieldOfStudy,
                  degree.institution?.name ?? null,
                ]
                  .filter((part) => part !== null)
                  .join(', ')}
              </span>
            </Fact>
          )}
        </dl>
        {expert.linkedinUrl === null ? null : (
          <ExternalLink href={expert.linkedinUrl} className="w-fit text-xs">
            {t('linkedin')}
          </ExternalLink>
        )}
      </div>
    </article>
  );
}
