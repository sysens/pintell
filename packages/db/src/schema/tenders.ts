import {
  ISSUER_CLOSED_NOTICE_STATUSES,
  type JsonValue,
  OPPORTUNITY_NOTICE_TYPES,
  type OpportunityDetails,
} from '@pintell/contracts';
import { gte, type SQL, sql } from 'drizzle-orm';
import { check, date, index, jsonb, pgTable, real, text, varchar } from 'drizzle-orm/pg-core';

import { users } from './accounts.js';
import { createdAt, descending, money, timestamptz, tsvector, updatedAt } from './columns.js';
import {
  budgetTypeEnum,
  categorySourceEnum,
  consultingAudienceEnum,
  consultingSubcategoryEnum,
  deadlinePrecisionEnum,
  noticeProvenanceEnum,
  noticeSourceEnum,
  opportunityKindEnum,
  sectorEnum,
  tenderCategoryEnum,
} from './enums.js';

function quoteLiteral(value: string): string {
  return `'${value.replaceAll("'", "''")}'`;
}

/**
 * The opportunity notice types (`OPPORTUNITY_NOTICE_TYPES`) as a literal SQL
 * list. The partial index below is only usable when a query states the same
 * predicate with literals: a bound parameter cannot prove the index predicate
 * under a generic prepared-statement plan. Filter open opportunities with
 * `isOpportunityNotice` rather than `inArray`.
 */
const OPPORTUNITY_TYPES_SQL = sql.raw(`(${OPPORTUNITY_NOTICE_TYPES.map(quoteLiteral).join(', ')})`);

/** `ISSUER_CLOSED_NOTICE_STATUSES` (lower case) as a literal SQL list. */
const ISSUER_CLOSED_STATUSES_SQL = sql.raw(
  `(${ISSUER_CLOSED_NOTICE_STATUSES.map(quoteLiteral).join(', ')})`,
);

/**
 * One procurement notice from any mirrored source, or entered by an operator.
 *
 * The upstream id (`OP00459233`, `ADB-CSRN-120545`, `EBRD-12345`) is the
 * primary key, so a re-sync updates the row it already wrote. A notice an
 * operator enters for a synced bank takes that bank's id for the same reason;
 * one no bank numbers takes a `MAN-` id.
 */
export const notices = pgTable(
  'notices',
  {
    id: text().primaryKey(),
    // The funder. `other` is a funder we do not sync, named by funder_name.
    source: noticeSourceEnum().notNull(),
    funderName: text(),
    // How the notice reached us. Syncs never write it, so a manual notice a
    // bank later publishes stays `manual` while the bank's data replaces its fields.
    provenance: noticeProvenanceEnum().notNull().default('feed'),
    // The operator who entered a manual notice; kept null when they are not
    // mirrored yet, and when they are deleted.
    createdByUserId: text().references(() => users.id, { onDelete: 'set null' }),
    noticeType: text(),
    noticeStatus: text(),
    noticeLanguage: text(),
    title: text(),

    noticeDate: date({ mode: 'string' }),
    // A forthcoming call's planned opening (EC), as the feed sends it: `notice_date`
    // is never in the future (feed audit 6.1, 2026-11-29).
    plannedOpeningDate: date({ mode: 'string' }),
    submissionDate: date({ mode: 'string' }),
    // The two halves upstream publishes, kept exactly as received: a date and a
    // free-text local clock with no zone.
    deadlineDate: date({ mode: 'string' }),
    deadlineTimeRaw: text(),
    // The halves resolved into one instant (domain/tenders deadlines). Every
    // open/closed decision compares against this, never against deadline_date:
    // midnight UTC of the closing day hid 3 of 27 genuinely open tenders when
    // the legacy list compared the date (measured 2026-08-07).
    deadlineAt: timestamptz(),
    deadlineTimeZone: text(),
    deadlinePrecision: deadlinePrecisionEnum(),

    // The single country shown to a reader.
    country: text(),
    // Every country the publisher files the notice under (ADB lists regional TA under
    // several); country filters match either column, and "Regional" matches `regionLabel`.
    countries: text()
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    regionLabel: text(),
    // Soft reference to projects.id with no constraint: notices arrive before
    // their project is mirrored, and the notice sync must never depend on the
    // project API being reachable first.
    projectId: text(),
    projectName: text(),
    bidReference: text(),

    procurementGroup: text(),
    procurementMethodCode: text(),
    procurementMethodName: text(),

    contactName: text(),
    contactOrganization: text(),
    contactAddress: text(),
    contactCity: text(),
    contactCountry: text(),
    contactPhone: text(),
    contactEmail: text(),
    contactWebUrl: text(),
    // The notice's own page (the IFB PDF, the portal notice) when the feed names one;
    // "original notice" links prefer it over the contact's site and the per-bank fallback.
    sourceUrl: text(),

    category: tenderCategoryEnum().notNull().default('unknown'),
    // `manual` and `ai` are protected from the periodic rules re-run.
    categorySource: categorySourceEnum(),
    categoryConfidence: real(),
    categoryRationale: text(),
    categoryUpdatedAt: timestamptz(),
    subcategory: consultingSubcategoryEnum(),
    subcategoryConfidence: real(),
    // Who may answer a consulting notice. Null is "not determined" and is never
    // offered as a filter value (legacy D35).
    consultingAudience: consultingAudienceEnum(),

    // Sanitised with the domain allow-list before storage: the only body ever
    // served. body_raw is kept for audit and re-sanitising and never leaves the
    // server.
    bodyHtml: text(),
    bodyRaw: text(),

    // The budget the notice itself states (never the project's financing) and
    // whether it is an estimate or a ceiling.
    estimatedValue: money(),
    currency: varchar({ length: 3 }),
    budgetType: budgetTypeEnum(),

    // The universal opportunity model every adapter fills (docs/ARCHITECTURE.md).
    opportunityKind: opportunityKindEnum().notNull().default('current'),
    // Pintell sector keys, and the bank's own labels they were mapped from.
    sectors: sectorEnum()
      .array()
      .notNull()
      .default(sql`'{}'::sector[]`),
    sectorLabels: text()
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    // Submission, cost estimate, evaluation, positions, apply channel… as the
    // bank's forms state them; validated with the contracts schema on write
    // and read. Null for a notice not read with the opportunity model yet.
    opportunity: jsonb().$type<OpportunityDetails>(),

    // SHA-256 of the upstream detail payload: an unchanged notice costs no write.
    contentHash: text(),
    // Hash of the listing row alone (ADB/EBRD), so a listing that did not change
    // skips the detail request entirely.
    listingHash: text(),
    detailFetchedAt: timestamptz(),
    rawPayload: jsonb().$type<JsonValue>(),

    createdAt: createdAt(),
    updatedAt: updatedAt(),
    lastSyncedAt: timestamptz().notNull().defaultNow(),
    // The IFI Aggregator deleted this notice while product data (requirements,
    // chats, compliance, requests…) still referenced it, so the mirror kept the
    // row instead of cascading that data away (docs/MIRROR.md, "Deletes").
    upstreamDeletedAt: timestamptz(),
    // When the notice's own content last changed: set on insert and on a write
    // whose content hash moved. A re-read that changed nothing moves
    // updated_at and last_synced_at but never this, so "modified since"
    // (`modifiedFrom`) means the notice itself was revised.
    contentChangedAt: timestamptz().notNull().defaultNow(),

    // Stored, not computed per query: ranking from a functional index re-parses
    // every matching body (652 ms for 300 rows on the legacy corpus, 68 ms from a
    // stored column, legacy D63). Legacy added it through a trigger only because
    // a STORED column on its populated table held an ACCESS EXCLUSIVE lock for
    // 79 s; this table is created empty, so the generated column costs nothing.
    // Accents are folded on both sides (`immutable_unaccent`, migration 0031;
    // `noticeSearchQuery` folds the query): a third of the open notices are
    // French, and "électrification" and "electrification" are one search.
    searchVector: tsvector().generatedAlwaysAs(
      (): SQL =>
        sql`setweight(to_tsvector('english', immutable_unaccent(coalesce(${notices.title}, ''))), 'A') || setweight(to_tsvector('english', immutable_unaccent(coalesce(${notices.projectName}, '') || ' ' || coalesce(${notices.bidReference}, '') || ' ' || coalesce(${notices.contactOrganization}, ''))), 'B') || setweight(to_tsvector('english', immutable_unaccent(coalesce(${notices.bodyHtml}, ''))), 'C')`,
    ),
  },
  (t) => [
    index('notices_source_idx').on(t.source),
    // The default list order; `id` breaks ties so page boundaries are stable.
    index('notices_notice_date_idx').on(t.noticeDate.desc().nullsLast(), descending(t.id)),
    index('notices_deadline_at_idx').on(t.deadlineAt),
    index('notices_country_idx').on(t.country),
    // Public country filters are case-insensitive (`?country=uzbekistan`).
    index('notices_country_upper_idx').on(sql`upper(${t.country})`),
    index('notices_countries_gin_idx').using('gin', t.countries),
    index('notices_category_idx').on(t.category, t.noticeDate.desc().nullsLast(), descending(t.id)),
    index('notices_subcategory_idx').on(
      t.subcategory,
      t.noticeDate.desc().nullsLast(),
      descending(t.id),
    ),
    index('notices_consulting_audience_idx').on(t.consultingAudience),
    index('notices_opportunity_kind_idx').on(t.opportunityKind),
    index('notices_sectors_gin_idx').using('gin', t.sectors),
    index('notices_procurement_method_idx').on(t.procurementMethodCode),
    index('notices_notice_type_idx').on(t.noticeType),
    index('notices_project_id_idx').on(t.projectId),
    index('notices_last_synced_at_idx').on(descending(t.lastSyncedAt)),
    index('notices_content_changed_at_idx').on(t.contentChangedAt),
    // The console's "added by an expert" filter: a few rows among the whole mirror.
    index('notices_manual_idx')
      .on(t.createdAt.desc())
      .where(sql`${t.provenance} = 'manual'`),
    index('notices_created_by_user_idx')
      .on(t.createdByUserId)
      .where(sql`${t.createdByUserId} is not null`),
    index('notices_search_vector_idx').using('gin', t.searchVector),
    // Reference-code probe and "did you mean" on titles (pg_trgm).
    index('notices_title_trgm_idx').using('gin', t.title.op('gin_trgm_ops')),
    // The retriever's reference-code probe (codes like TRIP-CS-01) matches bid
    // references with ILIKE; without this it scans the whole table.
    index('notices_bid_reference_trgm_idx').using('gin', t.bidReference.op('gin_trgm_ops')),
    // The focus feed and the auto-extraction sweep: open opportunities only.
    index('notices_open_opportunity_idx')
      .on(t.deadlineAt)
      .where(sql`${t.noticeType} in ${OPPORTUNITY_TYPES_SQL}`),
    check(
      'notices_category_confidence_range',
      sql`${t.categoryConfidence} is null or ${t.categoryConfidence} between 0 and 1`,
    ),
    check(
      'notices_subcategory_confidence_range',
      sql`${t.subcategoryConfidence} is null or ${t.subcategoryConfidence} between 0 and 1`,
    ),
    // Only Consulting is split further (legacy D37b, D35).
    check(
      'notices_subcategory_requires_consulting',
      sql`${t.subcategory} is null or ${t.category} = 'consulting'`,
    ),
    check(
      'notices_audience_requires_consulting',
      sql`${t.consultingAudience} is null or ${t.category} = 'consulting'`,
    ),
    check('notices_currency_iso', sql`${t.currency} is null or ${t.currency} ~ '^[A-Z]{3}$'`),
    // Compared as text: `other` joins the enum in the migration that adds this
    // check, and a new enum value cannot be used in that same transaction.
    check(
      'notices_funder_name_requires_other',
      sql`${t.funderName} is null or ${t.source}::text = 'other'`,
    ),
  ],
);

/**
 * The notice types a vendor can still respond to, as a literal-list predicate.
 * A notice the bank withdrew (deleted upstream, kept by the IFI mirror because
 * the product references it, docs/MIRROR.md "Deletes") is not one any more:
 * it leaves open lists, recommendations, digests and reminders everywhere.
 */
export function isOpportunityNotice(): SQL {
  return sql`(${notices.noticeType} in ${OPPORTUNITY_TYPES_SQL} and ${notices.upstreamDeletedAt} is null)`;
}

/**
 * The issuer closed or cancelled the notice (domain `isClosedByIssuer`): it is
 * no longer open, whatever its deadline. The feed's lifecycle sends these
 * statuses (docs/MIRROR.md); a closed notice still counts as an opportunity,
 * in the `closed` stage, so archives and statistics keep it.
 */
export function isClosedByIssuer(): SQL {
  return sql`(lower(btrim(coalesce(${notices.noticeStatus}, ''))) in ${ISSUER_CLOSED_STATUSES_SQL})`;
}

/**
 * An opportunity a bidder can still respond to (domain `isActionable`): its
 * deadline has not passed and its issuer has not closed or cancelled it. Every
 * "open" list, count, reminder and follow-up states this, never its own
 * `isOpportunityNotice() and deadline_at >= now`.
 *
 * `now` goes through a column operator (`gte`), never a bare template
 * parameter: drizzle's postgres-js driver does not serialise a raw `Date`.
 */
export function isOpenOpportunity(now: Date): SQL {
  return sql`(${isOpportunityNotice()} and ${gte(notices.deadlineAt, now)} and not ${isClosedByIssuer()})`;
}

/**
 * The default list order: newest notice date first, undated notices last, id
 * as the tie-breaker. Matches notices_notice_date_idx (and the category and
 * subcategory indexes) key for key, so a page is read in index order.
 */
export function noticeListOrder(): [SQL, SQL] {
  return [sql`${notices.noticeDate} desc nulls last`, sql`${notices.id} desc`];
}
