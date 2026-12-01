import type { IsrReport, RadarResult, RadarSeverity, RadarSources } from '@pintell/contracts';
import { sql } from 'drizzle-orm';
import { check, date, index, integer, jsonb, pgTable, text, varchar } from 'drizzle-orm/pg-core';

import { money, timestamptz } from './columns.js';
import { projectDocuments } from './projects.js';
import { notices } from './tenders.js';

/**
 * The tender risk radar (docs/RADAR.md). Results are recomputed, never
 * edited: a row is the latest run under `rules_version`, and a run under
 * older rules is recomputed rather than shown.
 */

/** One notice's own radars and its award's. */
export const noticeRadars = pgTable(
  'notice_radars',
  {
    noticeId: text()
      .primaryKey()
      .references(() => notices.id, { onDelete: 'cascade' }),
    projectId: text(),
    results: jsonb().$type<RadarResult[]>().notNull(),
    // The most serious signal among the notice's and the award's radars, for list badges.
    topSeverity: text().$type<RadarSeverity>(),
    rulesVersion: integer().notNull(),
    computedAt: timestamptz().notNull(),
  },
  (t) => [
    index('notice_radars_project_idx').on(t.projectId),
    check(
      'notice_radars_top_severity',
      sql`${t.topSeverity} is null or ${t.topSeverity} in ('high', 'medium', 'low', 'info')`,
    ),
  ],
);

/**
 * A project's buyer-history and health radars, shared by all its notices.
 * No foreign key: notices name projects that are not mirrored yet.
 */
export const projectRadars = pgTable('project_radars', {
  projectId: text().primaryKey(),
  results: jsonb().$type<RadarResult[]>().notNull(),
  sources: jsonb().$type<RadarSources>().notNull(),
  rulesVersion: integer().notNull(),
  computedAt: timestamptz().notNull(),
});

/**
 * An Implementation Status and Results Report read from the text the Bank
 * publishes beside the PDF. A document that could not be read keeps its
 * failure, so it is not fetched again on every run.
 */
export const projectIsrReports = pgTable(
  'project_isr_reports',
  {
    documentId: text()
      .primaryKey()
      .references(() => projectDocuments.id, { onDelete: 'cascade' }),
    projectId: text().notNull(),
    status: text().$type<'parsed' | 'failed' | 'not_isr'>().notNull(),
    report: jsonb().$type<IsrReport>(),
    archivedOn: date({ mode: 'string' }),
    error: text(),
    parserVersion: integer().notNull(),
    fetchedAt: timestamptz().notNull(),
  },
  (t) => [
    index('project_isr_reports_project_idx').on(t.projectId),
    check('project_isr_reports_status', sql`${t.status} in ('parsed', 'failed', 'not_isr')`),
  ],
);

/** A case registered with the World Bank Inspection Panel, with the projects it names. */
export const panelCases = pgTable('panel_cases', {
  id: text().primaryKey(),
  title: text().notNull(),
  country: text(),
  year: integer(),
  stage: text(),
  url: text().notNull(),
  projectIds: text()
    .array()
    .notNull()
    .default(sql`'{}'::text[]`),
  fetchedAt: timestamptz().notNull(),
});

/**
 * The cost estimate the World Bank publishes on a notice
 * (`bid_estimate_amount`), which the feed does not carry; read by the radar
 * per project from the Bank's notices API.
 */
export const noticeEstimates = pgTable('notice_estimates', {
  noticeId: text()
    .primaryKey()
    .references(() => notices.id, { onDelete: 'cascade' }),
  amount: money().notNull(),
  currency: varchar({ length: 3 }).notNull(),
  fetchedAt: timestamptz().notNull(),
});
