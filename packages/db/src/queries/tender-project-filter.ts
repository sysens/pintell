import { and, eq, gte, ilike, lte, type SQL, sql } from 'drizzle-orm';

import { projects } from '../schema/projects.js';
import { notices } from '../schema/tenders.js';

/** The parent-project part of `TenderFilterInput` (legacy `project_*`, `has_project`). */
export interface ProjectFilterInput {
  readonly hasProject?: boolean | undefined;
  readonly projectTeamLead?: string | undefined;
  readonly projectStatus?: string | undefined;
  readonly projectAgency?: string | undefined;
  readonly projectAmountMin?: number | undefined;
  readonly projectAmountMax?: number | undefined;
}

/** `%text%` with LIKE's own wildcards escaped, so `50%` looks for "50%". */
export function containsPattern(text: string): string {
  return `%${text.replace(/[\\%_]/gu, (char) => `\\${char}`)}%`;
}

function mirroredProject(where: readonly SQL[]): SQL {
  return sql`exists (select 1 from ${projects} where ${and(eq(projects.id, notices.projectId), ...where)})`;
}

/**
 * The parent-project filters as one EXISTS, so no caller has to join
 * `projects`. They read the mirrored project and so never match a notice whose
 * project is not mirrored yet; `hasProject` is what tells the two apart.
 * Names match as case-insensitive parts — upstream publishes several team
 * leads in one comma-separated string — and a status matches whole.
 */
export function projectCondition(filters: ProjectFilterInput): SQL | undefined {
  const parts = [
    filters.projectTeamLead === undefined
      ? undefined
      : ilike(projects.teamLeadRaw, containsPattern(filters.projectTeamLead)),
    filters.projectStatus === undefined
      ? undefined
      : sql`lower(${projects.status}) = lower(${filters.projectStatus})`,
    filters.projectAgency === undefined
      ? undefined
      : ilike(projects.implementingAgency, containsPattern(filters.projectAgency)),
    filters.projectAmountMin === undefined
      ? undefined
      : gte(projects.totalAmountUsd, String(filters.projectAmountMin)),
    filters.projectAmountMax === undefined
      ? undefined
      : lte(projects.totalAmountUsd, String(filters.projectAmountMax)),
  ].filter((part): part is SQL => part !== undefined);
  if (filters.hasProject === false) {
    // A project that is not mirrored has none of the attributes the others read.
    return parts.length === 0 ? sql`not ${mirroredProject([])}` : sql`false`;
  }
  return parts.length === 0 && filters.hasProject === undefined
    ? undefined
    : mirroredProject(parts);
}
