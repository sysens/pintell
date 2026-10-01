import type {
  ConsultingAudience,
  ConsultingSubcategory,
  FilterMatch,
  NoticeSource,
  OpportunityKind,
  Sector,
  TenderCategory,
  TenderStage,
} from '@pintell/contracts';
import {
  and,
  arrayContains,
  arrayOverlaps,
  eq,
  gte,
  ilike,
  inArray,
  isNotNull,
  isNull,
  lt,
  lte,
  or,
  type SQL,
  sql,
} from 'drizzle-orm';

import { documents, noticeDocuments } from '../schema/documents.js';
import { notices } from '../schema/tenders.js';
import { type AttributeFilterInput, attributeConditions } from './tender-attribute-filter.js';
import {
  containsPattern,
  type ProjectFilterInput,
  projectCondition,
} from './tender-project-filter.js';
import { stageCondition } from './tender-stage.js';

/**
 * The tender filter set (`tenderFiltersSchema` in @pintell/contracts) with the
 * two parts that need domain knowledge already resolved by the caller, because
 * the database package does not depend on the domain package:
 *
 * - `canonicalCountries`: the `country` values in upstream spelling
 *   (`canonicalCountry` from @pintell/domain/tenders), matched against the
 *   `countries` array. Defaults to `country` as given.
 * - `countryGroupMembers`: the members of the requested focus group
 *   (`groupCountries`). `null` is an unknown group, which matches nothing;
 *   `undefined` means no group filter.
 * - `focusCountries`: the focus region for `focus`, resolved the same way.
 */
export interface TenderFilterInput extends ProjectFilterInput, AttributeFilterInput {
  readonly q?: string | undefined;
  readonly country?: readonly string[] | undefined;
  readonly canonicalCountries?: readonly string[] | undefined;
  readonly countryMatch?: FilterMatch | undefined;
  readonly countryGroupMembers?: readonly string[] | null | undefined;
  readonly source?: readonly NoticeSource[] | undefined;
  readonly category?: readonly TenderCategory[] | undefined;
  readonly subcategory?: readonly ConsultingSubcategory[] | undefined;
  readonly audience?: ConsultingAudience | undefined;
  readonly sector?: readonly Sector[] | undefined;
  readonly sectorMatch?: FilterMatch | undefined;
  readonly kind?: readonly OpportunityKind[] | undefined;
  readonly noticeType?: readonly string[] | undefined;
  readonly procurementMethod?: readonly string[] | undefined;
  readonly stage?: readonly TenderStage[] | undefined;
  readonly deadlineFrom?: string | undefined;
  readonly deadlineTo?: string | undefined;
  readonly publishedFrom?: string | undefined;
  readonly publishedTo?: string | undefined;
  readonly modifiedFrom?: string | undefined;
  readonly projectId?: string | undefined;
  readonly hasDocuments?: boolean | undefined;
  readonly focus?: boolean | undefined;
  readonly focusCountries?: readonly string[] | null | undefined;
  readonly noticeId?: readonly string[] | undefined;
  readonly countryContains?: string | undefined;
  readonly noticeStatus?: string | undefined;
  readonly hasDeadline?: boolean | undefined;
}

/** `websearch_to_tsquery` over the stored `search_vector` (English configuration). */
export function noticeSearchQuery(q: string): SQL {
  return sql`websearch_to_tsquery('english', ${q})`;
}

/**
 * The filter set as SQL conditions over `notices`, to be ANDed by the caller.
 * One builder for the list, the facets, the awards feed, the saved-search
 * preview and the worker's digest, so an alert matches exactly what the list
 * shows (callers resolve geography with domain `resolveTenderFilters`):
 *
 * - list filters match any of their values; filters combine with AND;
 * - `q` matches the stored `search_vector` (GIN index) with websearch syntax;
 * - `country` matches the primary country case-insensitively
 *   (`notices_country_upper_idx`) or any listed country by canonical spelling
 *   (`notices_countries_gin_idx`) — ADB files regional work under several;
 *   with `countryMatch=all` every selected country must match either way;
 * - `sectorMatch=all` wants every selected sector (`sectors @>`), not any;
 * - an unknown `countryGroup` matches nothing — a typo returns an empty list,
 *   never the archive (the opposite of the ingest gate, domain `ingestScope`);
 * - `stage` follows domain `tenderStage` against `now`, on `deadline_at`, never
 *   on the calendar date (midnight UTC hid 3 of 27 open tenders, legacy). An
 *   award is a `Contract Award` notice: `contract_awards` rows are only ever
 *   parsed from those, so award existence adds no case the type misses;
 * - `deadlineFrom`/`deadlineTo` bound `deadline_at` by whole UTC days;
 *   `publishedFrom`/`publishedTo` bound the published calendar date;
 *   `modifiedFrom` bounds `content_changed_at`, which a re-read that changed
 *   nothing leaves alone;
 * - `hasDocuments` means a fetched public document (never an organization's
 *   private upload, which must not change what anyone else's list shows);
 * - `focus` is legacy's actionable feed, an open opportunity in the focus
 *   region; `false` is its complement, NULLs included on that side;
 * - the `project*` filters read the mirrored parent project (`projectCondition`);
 * - `countryContains` and `noticeStatus` are case-insensitive (part, whole);
 * - status, eligibility, language, authority and budget read the notice's own
 *   attributes (`attributeConditions`).
 *
 * Opportunity tests use the literal-list predicate `isOpportunityNotice()`,
 * which is what lets PostgreSQL use the open-opportunity partial index.
 */
export function tenderFilterConditions(filters: TenderFilterInput, now: Date): SQL[] {
  const conditions: (SQL | undefined)[] = [
    filters.q === undefined
      ? undefined
      : sql`${notices.searchVector} @@ ${noticeSearchQuery(filters.q)}`,
    filters.country === undefined || filters.country.length === 0
      ? undefined
      : countryCondition(
          filters.country,
          filters.canonicalCountries ?? filters.country,
          filters.countryMatch,
        ),
    filters.countryGroupMembers === undefined
      ? undefined
      : groupCondition(filters.countryGroupMembers),
    listCondition(filters.source, (values) => inArray(notices.source, values)),
    listCondition(filters.category, (values) => inArray(notices.category, values)),
    listCondition(filters.subcategory, (values) => inArray(notices.subcategory, values)),
    filters.audience === undefined ? undefined : eq(notices.consultingAudience, filters.audience),
    listCondition(filters.sector, (values) =>
      (filters.sectorMatch === 'all' ? arrayContains : arrayOverlaps)(notices.sectors, values),
    ),
    listCondition(filters.kind, (values) => inArray(notices.opportunityKind, values)),
    listCondition(filters.noticeType, (values) => inArray(notices.noticeType, values)),
    listCondition(filters.procurementMethod, (values) =>
      inArray(notices.procurementMethodCode, values),
    ),
    filters.stage === undefined || filters.stage.length === 0
      ? undefined
      : or(...filters.stage.map((stage) => stageCondition(stage, now))),
    filters.deadlineFrom === undefined
      ? undefined
      : gte(notices.deadlineAt, startOfUtcDay(filters.deadlineFrom, 0)),
    filters.deadlineTo === undefined
      ? undefined
      : lt(notices.deadlineAt, startOfUtcDay(filters.deadlineTo, 1)),
    filters.publishedFrom === undefined
      ? undefined
      : gte(notices.noticeDate, filters.publishedFrom),
    filters.publishedTo === undefined ? undefined : lte(notices.noticeDate, filters.publishedTo),
    filters.modifiedFrom === undefined
      ? undefined
      : gte(notices.contentChangedAt, startOfUtcDay(filters.modifiedFrom, 0)),
    filters.projectId === undefined ? undefined : eq(notices.projectId, filters.projectId),
    filters.hasDocuments === undefined ? undefined : documentsCondition(filters.hasDocuments),
    filters.focus === undefined
      ? undefined
      : focusCondition(filters.focus, filters.focusCountries, now),
    listCondition(filters.noticeId, (values) => inArray(notices.id, values)),
    filters.countryContains === undefined
      ? undefined
      : ilike(notices.country, containsPattern(filters.countryContains)),
    filters.noticeStatus === undefined
      ? undefined
      : sql`lower(${notices.noticeStatus}) = lower(${filters.noticeStatus})`,
    filters.hasDeadline === undefined
      ? undefined
      : (filters.hasDeadline ? isNotNull : isNull)(notices.deadlineDate),
    projectCondition(filters),
    ...attributeConditions(filters, now),
  ];
  return conditions.filter((condition): condition is SQL => condition !== undefined);
}

/** Every condition ANDed, or undefined when the filter set is empty. */
export function tenderFilterWhere(filters: TenderFilterInput, now: Date): SQL | undefined {
  const conditions = tenderFilterConditions(filters, now);
  return conditions.length === 0 ? undefined : and(...conditions);
}

/** The filter keys a caller can drop, e.g. to count one facet without its own filter. */
export type TenderFilterKey = keyof TenderFilterInput;

/** The same filters without `keys` (a facet is counted with its own filter excluded). */
export function withoutFilters(
  filters: TenderFilterInput,
  keys: readonly TenderFilterKey[],
): TenderFilterInput {
  const omitted = new Set<string>(keys);
  return Object.fromEntries(Object.entries(filters).filter(([key]) => !omitted.has(key)));
}

function listCondition<Value extends string>(
  values: readonly Value[] | undefined,
  build: (values: Value[]) => SQL,
): SQL | undefined {
  return values === undefined || values.length === 0 ? undefined : build([...values]);
}

/**
 * Any selected country, or with `all` each of them — every one tested on both
 * columns, since the primary country is not always among the listed ones.
 * `canonical` is parallel to `typed` (`resolveTenderFilters` maps one to one).
 */
function countryCondition(
  typed: readonly string[],
  canonical: readonly string[],
  match: FilterMatch | undefined,
): SQL {
  if (match === 'all' && typed.length > 1) {
    const each = typed.map((country, index) =>
      countryCondition([country], [canonical[index] ?? country], 'any'),
    );
    return sql`(${sql.join(each, sql` and `)})`;
  }
  const upper = typed.map((country) => country.trim().toUpperCase());
  const spelled = [...new Set(canonical)];
  return sql`(upper(${notices.country}) in ${upper} or ${arrayOverlaps(notices.countries, spelled)})`;
}

function groupCondition(members: readonly string[] | null): SQL {
  return members === null || members.length === 0
    ? sql`false`
    : arrayOverlaps(notices.countries, [...members]);
}

/** Midnight UTC of a `YYYY-MM-DD` date, `plusDays` later. */
export function startOfUtcDay(date: string, plusDays: number): Date {
  const start = new Date(`${date}T00:00:00.000Z`);
  return new Date(start.getTime() + plusDays * 86_400_000);
}

/** A fetched, public document linked to the notice (the `hasDocuments` meaning). */
export function hasReadableDocument(): SQL<boolean> {
  return sql<boolean>`exists (select 1 from ${noticeDocuments} inner join ${documents} on ${documents.id} = ${noticeDocuments.documentId} where ${noticeDocuments.noticeId} = ${notices.id} and ${documents.status} = 'fetched' and ${documents.ownerOrganizationId} is null)`;
}

function documentsCondition(wanted: boolean): SQL {
  const readable = hasReadableDocument();
  return wanted ? readable : sql`not ${readable}`;
}

/** Legacy `focus`: `false` is the complement, undated and untyped notices included. */
function focusCondition(
  wanted: boolean,
  members: readonly string[] | null | undefined,
  now: Date,
): SQL {
  const region = members === undefined ? sql`true` : groupCondition(members);
  const focused = sql`(${stageCondition('open', now)} and ${region})`;
  return wanted ? focused : sql`not coalesce(${focused}, false)`;
}
