import type { AmbiguityFlag, JvEvaluation } from '@pintell/contracts';
import { sql } from 'drizzle-orm';
import { boolean, check, index, pgTable, text, uuid } from 'drizzle-orm/pg-core';

import { updatedAt } from './columns.js';
import { extractionRuns } from './compliance-runs.js';
import { notices } from './tenders.js';

/**
 * The selection's own rules, one row per notice, from its latest public
 * extraction (M3 §3 "jv_rules", "submission"): whether firms may form a JV
 * and how its experience is measured, one EOI per firm, the submission
 * languages, whether experts are scored at shortlisting. They decide how a
 * firm may bid rather than whether it qualifies, so they sit beside the
 * criteria, never among them. A null is the tender's silence, not a "no".
 */
export const noticeTenderRules = pgTable(
  'notice_tender_rules',
  {
    noticeId: text()
      .primaryKey()
      .references(() => notices.id, { onDelete: 'cascade' }),
    selectionMethod: text(),
    // ISO 639-1 codes.
    submissionLanguages: text()
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    jvAllowed: boolean(),
    jvEvaluation: text().$type<JvEvaluation>(),
    subconsultantExperienceCounted: boolean(),
    oneEoiPerFirm: boolean(),
    keyExpertsEvaluatedAtShortlist: boolean(),
    ambiguityFlags: text()
      .array()
      .$type<AmbiguityFlag[]>()
      .notNull()
      .default(sql`'{}'::text[]`),
    // Verbatim sentences that state the rules, each found in the source read.
    evidenceQuotes: text()
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    runId: uuid().references(() => extractionRuns.id, { onDelete: 'set null' }),
    updatedAt: updatedAt(),
  },
  (t) => [
    index('notice_tender_rules_run_idx').on(t.runId),
    check(
      'notice_tender_rules_jv_evaluation',
      sql`${t.jvEvaluation} is null or ${t.jvEvaluation} in ('combined', 'each_member', 'lead_only')`,
    ),
  ],
);
