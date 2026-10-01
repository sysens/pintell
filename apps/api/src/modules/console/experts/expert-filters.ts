import type { ExpertFilters, ExpertSort } from '@pintell/contracts';
import { expertExperiences, experts } from '@pintell/db/schema';
import { asc, desc, type SQL, sql } from 'drizzle-orm';

import { expertConditions } from '../../experts/expert-filters.js';

/**
 * Whole years covered by the expert's dated experience, overlaps merged
 * (`range_agg` unions the periods; an open period runs to today). Null when
 * nothing is dated. Shown on the card and used by the experience sort.
 */
export const experienceYears = sql<
  number | null
>`(select floor(sum(upper(period) - lower(period)) / 365.25)::int from unnest((select range_agg(daterange(${expertExperiences.startDate}, coalesce(${expertExperiences.endDate}, current_date), '[)')) from ${expertExperiences} where ${expertExperiences.expertId} = ${experts.id} and ${expertExperiences.startDate} is not null and coalesce(${expertExperiences.endDate}, current_date) > ${expertExperiences.startDate})) as period)`;

/**
 * The console list filters, exactly the directory's (legacy `filter_directory`,
 * L-55): every search word must appear somewhere on the profile — name,
 * summaries, any linked vocabulary value, experience or study text; a job
 * matches on the profile or in the experience history; minimum experience is
 * the span from the first dated start to the last end. One definition, so the
 * operator and the vendor never see two answers to the same filter. The
 * console filters on one language, which is the directory's list of one.
 */
export function expertFilterConditions(filters: ExpertFilters): SQL[] {
  const { language, ...rest } = filters;
  return expertConditions(language === undefined ? rest : { ...rest, language: [language] });
}

export function expertOrder(sort: ExpertSort): SQL[] {
  switch (sort) {
    case 'name':
      return [sql`lower(${experts.fullName})`, asc(experts.id)];
    case 'updated':
      return [desc(experts.updatedAt), asc(experts.id)];
    case 'experience':
      return [
        sql`${experienceYears} desc nulls last`,
        sql`lower(${experts.fullName})`,
        asc(experts.id),
      ];
  }
}
