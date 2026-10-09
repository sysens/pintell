import type { ConsoleDocumentListQuery, ExplorerProjectListQuery } from '@pintell/contracts';
import {
  documents,
  isOpportunityNotice,
  noticeDocuments,
  notices,
  projects,
} from '@pintell/db/schema';
import {
  and,
  arrayOverlaps,
  eq,
  exists,
  gte,
  inArray,
  isNotNull,
  isNull,
  or,
  type SQL,
  sql,
} from 'drizzle-orm';

import { matchesText } from '../shared/sql.js';
import { stageCondition } from './document-rows.js';

/**
 * Projects with at least one open opportunity in the focus countries — the
 * legacy explorer's default `focus` scope (`actionable().in_country_group()`).
 * `members` null is an unknown group: no country bound. The subquery reads
 * `notices` again; inside it the name refers to its own FROM.
 */
export function focusProjectCondition(now: Date, members: readonly string[] | null): SQL {
  const open = sql`${isOpportunityNotice()} and ${gte(notices.deadlineAt, now)}`;
  const inGroup =
    members === null
      ? sql`true`
      : (or(
          inArray(notices.country, [...members]),
          arrayOverlaps(notices.countries, [...members]),
        ) ?? sql`false`);
  return sql`${notices.projectId} in (select ${notices.projectId} from ${notices} where ${notices.projectId} is not null and ${open} and ${inGroup})`;
}

/** The project list's filters over `notices` left-joined to `projects`. */
export function projectListConditions(query: ExplorerProjectListQuery, focus: SQL | null): SQL[] {
  const conditions: SQL[] = [isNotNull(notices.projectId)];
  if (focus !== null) {
    conditions.push(focus);
  }
  if (query.q !== undefined) {
    conditions.push(matchesText(query.q, [notices.projectId, notices.projectName, projects.name]));
  }
  if (query.country !== undefined) {
    const byNotice = eq(notices.country, query.country);
    conditions.push(or(byNotice, eq(projects.country, query.country)) ?? byNotice);
  }
  return conditions;
}

/** A document linked by the notice. */
export function linkedToNotice(noticeId: string): SQL {
  return exists(
    sql`(select 1 from ${noticeDocuments} where ${noticeDocuments.documentId} = ${documents.id} and ${noticeDocuments.noticeId} = ${noticeId})`,
  );
}

/** A document linked by any notice of the project. */
export function linkedToProject(projectId: string): SQL {
  return exists(
    sql`(select 1 from ${noticeDocuments} inner join ${notices} on ${notices.id} = ${noticeDocuments.noticeId} where ${noticeDocuments.documentId} = ${documents.id} and ${notices.projectId} = ${projectId})`,
  );
}

/** The documents list's filters (legacy `AdminDocumentViewSet`). */
export function documentListConditions(
  query: ConsoleDocumentListQuery,
  searchPrivateLinks = false,
): SQL[] {
  const conditions: SQL[] = [];
  if (query.status !== undefined) {
    conditions.push(inArray(documents.status, query.status));
  }
  if (query.kind !== undefined) {
    conditions.push(inArray(documents.kind, query.kind));
  }
  if (query.origin !== undefined) {
    conditions.push(eq(documents.origin, query.origin));
  }
  if (query.stage !== undefined) {
    conditions.push(stageCondition(query.stage));
  }
  if (query.noticeId !== undefined) {
    conditions.push(linkedToNotice(query.noticeId));
  }
  if (query.projectId !== undefined) {
    conditions.push(linkedToProject(query.projectId));
  }
  if (query.hasTextLayer !== undefined) {
    conditions.push(eq(documents.hasTextLayer, query.hasTextLayer));
  }
  if (query.q !== undefined) {
    // A private upload's link is matched only for whoever may read it (see
    // `toConsoleDocument`); otherwise a search would reveal it character by character.
    const byLink = matchesText(query.q, [documents.url]);
    conditions.push(
      or(
        matchesText(query.q, [documents.filename, documents.title]),
        searchPrivateLinks ? byLink : and(isNull(documents.ownerOrganizationId), byLink),
      ) ?? byLink,
    );
  }
  return conditions;
}
