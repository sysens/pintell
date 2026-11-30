import { Injectable } from '@nestjs/common';
import { REGIONAL_COUNTRY } from '@pintell/contracts';
import {
  type DatabaseHandle,
  stageExpression,
  type TenderFilterInput,
  type TenderFilterKey,
  tenderFilterWhere,
  withoutFilters,
} from '@pintell/db';
import { notices } from '@pintell/db/schema';
import { arrayOverlaps, type SQL, sql } from 'drizzle-orm';

import { InjectDatabase } from '../../infrastructure/database/database.module.js';
import type { CountryGroupDefinition } from './tender-filters.js';

/** Long-tail facets (countries, notice types, methods) list their most frequent values only. */
export const FACET_LIMIT = 300;
/** Languages: past the most frequent few, a picker lists parse noise, not choices. */
export const LANGUAGE_FACET_LIMIT = 30;

/** One bucket of one facet. `label` carries a method's name, or a group key for group rows. */
export interface FacetRow {
  readonly facet: FacetName;
  readonly value: string | null;
  readonly label: string | null;
  readonly count: number;
}

export type FacetName =
  | 'total'
  | 'country'
  | 'group'
  | 'group_country'
  | 'source'
  | 'category'
  | 'subcategory'
  | 'audience'
  | 'sector'
  | 'notice_type'
  | 'method'
  | 'stage'
  | 'language';

/**
 * Every facet in one statement (one round trip, one pooled connection, run
 * sequentially by PostgreSQL rather than as ten concurrent queries). Each arm
 * counts its facet under all *other* active filters — excluding its own, so
 * choosing "Uzbekistan" does not collapse the country list to one entry.
 */
export function facetQuery(
  filters: TenderFilterInput,
  now: Date,
  groups: readonly CountryGroupDefinition[],
): SQL {
  const where = (omit: readonly TenderFilterKey[]): SQL =>
    tenderFilterWhere(withoutFilters(filters, omit), now) ?? sql`true`;
  const counted = sql`count(*)::int`;
  // Facet names are a closed set of constants, written as literals so the
  // statement reads (and is tested) arm by arm.
  const name = (facet: FacetName): SQL => sql.raw(`'${facet}'::text`);
  const grouped = (facet: FacetName, column: SQL, omit: readonly TenderFilterKey[]): SQL =>
    sql`(select ${name(facet)}, ${column}::text, null::text, ${counted} from ${notices} where ${where(omit)} and ${column} is not null group by 2)`;
  const top = (
    facet: FacetName,
    column: SQL,
    label: SQL,
    omit: readonly TenderFilterKey[],
    limit = FACET_LIMIT,
  ): SQL =>
    sql`(select ${name(facet)}, ${column}::text, ${label}, ${counted} from ${notices} where ${where(omit)} and ${column} is not null group by 2 order by 4 desc, 2 limit ${sql.raw(String(limit))})`;
  const unnested = sql`cross join lateral unnest(${notices.countries}) as listed(country)`;
  const filedUnder = sql`cross join lateral unnest(${notices.sectors}) as filed(sector)`;

  const arms: SQL[] = [
    sql`(select 'total'::text as facet, null::text as value, null::text as label, ${counted} as count from ${notices} where ${where([])})`,
    sql`(select 'country'::text, listed.country, null::text, ${counted} from ${notices} ${unnested} where ${where(['country', 'canonicalCountries'])} and listed.country <> '' group by 2 order by 4 desc, 2 limit ${sql.raw(String(FACET_LIMIT))})`,
    // Regional notices as one more country value (the filter matches `region_label`);
    // no row when there are none.
    sql`(select 'country'::text, ${REGIONAL_COUNTRY}::text, null::text, ${counted} from ${notices} where ${where(['country', 'canonicalCountries'])} and ${notices.regionLabel} is not null having count(*) > 0)`,
    ...groups.flatMap((group) => [
      sql`(select 'group'::text, ${group.key}::text, null::text, ${counted} from ${notices} where ${where(['countryGroupMembers'])} and ${arrayOverlaps(notices.countries, [...group.members])})`,
      // Per member, without the country filter either: picking one country
      // must not zero the others in the flag strip that picked it.
      sql`(select 'group_country'::text, listed.country, ${group.key}::text, ${counted} from ${notices} ${unnested} where ${where(['countryGroupMembers', 'country', 'canonicalCountries', 'countryContains'])} and listed.country in ${[...group.members]} group by 2)`,
    ]),
    grouped('source', sql`${notices.source}`, ['source']),
    grouped('category', sql`${notices.category}`, ['category']),
    grouped('subcategory', sql`${notices.subcategory}`, ['subcategory']),
    grouped('audience', sql`${notices.consultingAudience}`, ['audience']),
    // A notice filed under several sectors counts once in each of them.
    sql`(select 'sector'::text, filed.sector::text, null::text, ${counted} from ${notices} ${filedUnder} where ${where(['sector'])} group by 2)`,
    top('notice_type', sql`${notices.noticeType}`, sql`null::text`, ['noticeType']),
    top(
      'method',
      sql`${notices.procurementMethodCode}`,
      sql`max(${notices.procurementMethodName})`,
      ['procurementMethod'],
    ),
    grouped('stage', stageExpression(now), ['stage']),
    top(
      'language',
      sql`nullif(${notices.noticeLanguage}, '')`,
      sql`null::text`,
      ['language'],
      LANGUAGE_FACET_LIMIT,
    ),
  ];
  return sql.join(arms, sql` union all `);
}

@Injectable()
export class TenderFacetsRepository {
  constructor(@InjectDatabase() private readonly database: DatabaseHandle) {}

  async facets(
    filters: TenderFilterInput,
    now: Date,
    groups: readonly CountryGroupDefinition[],
  ): Promise<FacetRow[]> {
    const rows = await this.database.db.execute<Pick<FacetRow, keyof FacetRow>>(
      facetQuery(filters, now, groups),
    );
    return [...rows];
  }
}
