import { sql } from 'drizzle-orm';
import { check, index, jsonb, pgTable, real, text } from 'drizzle-orm/pg-core';

import { createdAt, timestamptz, updatedAt } from './columns.js';
import { emailSourceEnum } from './enums.js';

/** A public URL found for a team lead. The page behind it is never fetched or mirrored. */
export interface TeamLeadLink {
  kind: string;
  url: string;
  label?: string | undefined;
}

/**
 * One World Bank task team leader, enriched once per person.
 *
 * Only work addresses are stored. `email_source` says whether the address was
 * derived from the Bank's staff pattern or seen published; the API never
 * presents a derived address as a confirmed one.
 */
export const teamLeads = pgTable(
  'team_leads',
  {
    // Normalised name, so one person spelled slightly differently across two
    // projects collapses to one row.
    slug: text().primaryKey(),
    name: text().notNull(),
    title: text(),
    // Global Practice or department, as published.
    unit: text(),
    dutyStation: text(),

    email: text(),
    emailSource: emailSourceEnum(),
    emailConfidence: real(),

    summary: text(),
    // Biography from the Bank's own staff/author page (first-party source).
    bio: text(),
    profileUrl: text(),
    bankPageUrl: text(),
    // Referenced, never copied: the portrait stays hosted by the Bank.
    photoUrl: text(),
    links: jsonb().$type<TeamLeadLink[]>().notNull().default([]),

    bankPageCheckedAt: timestamptz(),
    enrichedAt: timestamptz(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index('team_leads_name_idx').on(t.name),
    check(
      'team_leads_email_confidence_range',
      sql`${t.emailConfidence} is null or ${t.emailConfidence} between 0 and 1`,
    ),
    check('team_leads_email_has_source', sql`${t.email} is null or ${t.emailSource} is not null`),
  ],
);
