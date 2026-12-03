import type { AwardPriceParts } from '@pintell/contracts';
import { sql } from 'drizzle-orm';
import {
  bigint,
  boolean,
  check,
  date,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  unique,
} from 'drizzle-orm/pg-core';

import { money, timestamptz } from './columns.js';
import { bidderRoleEnum } from './enums.js';
import { notices } from './tenders.js';

/**
 * Structured details parsed out of a Contract Award notice body. Upstream
 * publishes the winner, prices and duration only as prose; columns are what
 * make competitor analysis possible.
 */
export const contractAwards = pgTable(
  'contract_awards',
  {
    noticeId: text()
      .primaryKey()
      .references(() => notices.id, { onDelete: 'cascade' }),
    awardDate: date({ mode: 'string' }),
    contractDuration: text(),
    // What upstream printed: an ISO code on the main template ("BDT"), the
    // currency's name on the Small Assignment one ("Kyrgyzstan Som"). Kept
    // verbatim; the radar reads the names it knows as codes (domain radar
    // currency-names.ts).
    // The first currency the notice printed; each price below is set only
    // when it is one amount in this currency.
    currency: text(),
    bidOpeningPrice: money(),
    evaluatedPrice: money(),
    contractPrice: money(),
    // Every price as printed, each currency part with its own code: a contract
    // signed in "USD 9,526,957.95; UZS 20,732,732,614.47" (OP00082726) or in
    // another currency than its evaluation. Null where the row came from the
    // feed, whose parser keeps one currency (awardPricePartsSchema).
    priceParts: jsonb().$type<AwardPriceParts>(),

    // The first awarded bidder, flattened. A joint venture wins as several
    // firms (award_bidders), and spreading it across these columns would either
    // double-count the contract or name a company that does not exist.
    supplierName: text(),
    // Normalised supplier name, the key company roll-ups group by.
    supplierNameKey: text(),
    supplierCountry: text(),
    supplierWebsite: text(),
    supplierWebsiteSource: text(),
    supplierWebsiteCheckedAt: timestamptz(),
    // Upstream prints "Individual Consultant" where the awardee is a person it
    // does not name (1,744 legacy awards). The award and its price are real;
    // the supplier columns stay empty so the placeholder never becomes the
    // largest "firm" in the archive.
    isAnonymous: boolean().notNull().default(false),

    // Bumped by the parser on every fix; rows behind the current version are
    // re-parsed from the stored body (legacy D36: evaluated bidders went from
    // 4 to 5,121 on the first re-parse).
    parserVersion: integer().notNull(),
    parsedAt: timestamptz().notNull().defaultNow(),
  },
  (t) => [
    index('contract_awards_award_date_idx').on(t.awardDate.desc().nullsLast()),
    index('contract_awards_supplier_name_key_idx').on(t.supplierNameKey),
    index('contract_awards_supplier_country_idx').on(t.supplierCountry),
    index('contract_awards_parser_version_idx').on(t.parserVersion),
    check(
      'contract_awards_anonymous_has_no_supplier',
      sql`not ${t.isAnonymous} or ${t.supplierName} is null`,
    ),
  ],
);

/**
 * One bidder in one role on one award. The notice publishes awarded, evaluated
 * and rejected bidders separately, and they stay separate: losing on price and
 * being ruled non-responsive are different facts about a competitor.
 */
export const awardBidders = pgTable(
  'award_bidders',
  {
    id: bigint({ mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
    noticeId: text()
      .notNull()
      .references(() => contractAwards.noticeId, { onDelete: 'cascade' }),
    role: bidderRoleEnum().notNull(),
    // Order within the role's list as published.
    position: integer().notNull(),
    name: text().notNull(),
    // Normalised name for company roll-ups across awards.
    nameKey: text().notNull(),
    // Upstream registry id printed after the name, e.g. "(851176)".
    reference: text(),
    address: text(),
    country: text(),
    // The most final price that is one amount in one currency, in that
    // currency; a price in several currencies is passed over (see price_parts).
    price: money(),
    currency: text(),
    // The bid's prices as printed, each currency part with its own code.
    priceParts: jsonb().$type<AwardPriceParts>(),
    rejectionReason: text(),
    // Co-members when this bidder is a joint venture.
    jvMembers: jsonb().$type<string[]>().notNull().default([]),
  },
  (t) => [
    unique('award_bidders_notice_role_position_key').on(t.noticeId, t.role, t.position),
    index('award_bidders_name_key_idx').on(t.nameKey),
    // Company search on the awards feed and the companies roster matches
    // `name_key like '%…%'`; a leading wildcard needs trigrams, not the btree.
    index('award_bidders_name_key_trgm_idx').using('gin', t.nameKey.op('gin_trgm_ops')),
    check('award_bidders_position_non_negative', sql`${t.position} >= 0`),
  ],
);

/**
 * Name keys that are another key's firm: "ADAY GRUP İNŞAAT" and "ADAY GROUP
 * INSAAT" are one company. Rebuilt whole from `award_bidders` by the
 * `merge-companies` job (the domain's `mergeFirms`); a key with no row here
 * is its own firm, so an empty table is the per-spelling roster. `firm_key`
 * is itself a name key (the most printed spelling), never a row here.
 */
export const companyAliases = pgTable(
  'company_aliases',
  {
    nameKey: text().primaryKey(),
    firmKey: text().notNull(),
    computedAt: timestamptz().notNull(),
  },
  (t) => [
    index('company_aliases_firm_key_idx').on(t.firmKey),
    check('company_aliases_not_self', sql`${t.nameKey} <> ${t.firmKey}`),
  ],
);
