import { sql } from 'drizzle-orm';
import { check, date, index, integer, jsonb, pgTable, primaryKey, text } from 'drizzle-orm/pg-core';

import { createdAt, money, timestamptz, updatedAt } from './columns.js';
import { noticeSourceEnum, sectorEnum } from './enums.js';
import { teamLeads } from './people.js';

/**
 * The project behind a notice — World Bank `P167598`, ADB `59508-001`: financing,
 * documents and (World Bank) the Environmental and Social Review Summary,
 * mirrored once per project rather than per notice. The id is the bank's own
 * project number, as its notices carry it; the banks' number formats are
 * disjoint, and `source` records which bank a row came from.
 */
export const projects = pgTable(
  'projects',
  {
    id: text().primaryKey(),
    source: noticeSourceEnum().notNull().default('worldbank'),
    name: text(),
    description: text(),
    country: text(),
    status: text(),
    lendingInstrument: text(),
    implementingAgency: text(),
    // Upstream `teamleadname` as published (comma-separated names, no address).
    // Parsed people live in project_team_leads → team_leads.
    teamLeadRaw: text(),
    sectors: jsonb().$type<string[]>().notNull().default([]),
    // Pintell sector keys mapped from `sectors` by the bank's adapter.
    sectorKeys: sectorEnum()
      .array()
      .notNull()
      .default(sql`'{}'::sector[]`),
    themes: jsonb().$type<string[]>().notNull().default([]),
    // The address the bank publishes for questions about the project (ADB's
    // project officer); World Bank people live in project_team_leads instead.
    contactEmail: text(),

    // Upstream formats amounts as "20,000,000" strings and sometimes omits them,
    // so the text is kept beside the parsed number.
    totalAmountDisplay: text(),
    totalAmountUsd: money(),
    commitmentAmountUsd: money(),
    boardApprovalDate: date({ mode: 'string' }),
    closingDate: date({ mode: 'string' }),

    esrsReportNo: text(),
    esrsDate: date({ mode: 'string' }),
    esrsTitle: text(),
    esrsPdfUrl: text(),
    esrsPageUrl: text(),

    documentsCount: integer().notNull().default(0),
    projectUrl: text(),

    // fetched_at is the last successful mirror; last_attempt_at moves on every
    // try. error_count counts consecutive failures, is reset by the first clean
    // sync and drives next_retry_at, so a permanently unknown project stops
    // being retried every cycle without ever being written off.
    fetchedAt: timestamptz(),
    documentsFetchedAt: timestamptz(),
    lastAttemptAt: timestamptz(),
    lastError: text(),
    errorCount: integer().notNull().default(0),
    nextRetryAt: timestamptz(),

    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    // The staleness sweep reads the oldest successful fetch first.
    index('projects_fetched_at_idx').on(t.fetchedAt),
    index('projects_retry_due_idx')
      .on(t.nextRetryAt)
      .where(sql`${t.errorCount} > 0`),
    index('projects_country_idx').on(t.country),
    check('projects_error_count_non_negative', sql`${t.errorCount} >= 0`),
    check('projects_documents_count_non_negative', sql`${t.documentsCount} >= 0`),
  ],
);

/**
 * One document a bank publishes for the project, keyed by the bank's own id
 * for it: the World Bank Documents & Reports guid, or for ADB (whose IATI feed
 * gives none) a hash of the document URL.
 */
export const projectDocuments = pgTable(
  'project_documents',
  {
    id: text().primaryKey(),
    projectId: text()
      .notNull()
      .references(() => projects.id, { onDelete: 'cascade' }),
    title: text(),
    docType: text(),
    docDate: date({ mode: 'string' }),
    url: text(),
    pdfUrl: text(),
    textUrl: text(),
    language: text(),
    fetchedAt: timestamptz().notNull().defaultNow(),
  },
  (t) => [
    index('project_documents_project_date_idx').on(t.projectId, t.docDate.desc().nullsLast()),
    index('project_documents_doc_type_idx').on(t.docType),
  ],
);

/**
 * Which Bank staff lead which project. The same team lead runs several
 * projects, so the person is enriched once in team_leads, not per notice.
 */
export const projectTeamLeads = pgTable(
  'project_team_leads',
  {
    projectId: text()
      .notNull()
      .references(() => projects.id, { onDelete: 'cascade' }),
    teamLeadSlug: text()
      .notNull()
      .references(() => teamLeads.slug, { onDelete: 'cascade' }),
    // Position of the name in upstream `teamleadname`, so the published order
    // survives the split into rows.
    position: integer().notNull().default(0),
  },
  (t) => [
    primaryKey({ columns: [t.projectId, t.teamLeadSlug] }),
    index('project_team_leads_team_lead_idx').on(t.teamLeadSlug),
  ],
);
