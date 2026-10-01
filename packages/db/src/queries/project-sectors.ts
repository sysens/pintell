import { and, eq, inArray, type SQL, sql } from 'drizzle-orm';

import type { Executor } from '../client.js';
import { projects } from '../schema/projects.js';
import { notices } from '../schema/tenders.js';

/** Which notices to bring in line: these notices, the notices of these projects, or all. */
export type SectorInheritanceScope =
  { readonly noticeIds: readonly string[] } | { readonly projectIds: readonly string[] } | 'all';

/**
 * Gives every notice that states no sector labels of its own its project's
 * sector keys: World Bank notices name no sector, their projects do. A notice
 * with labels of its own (ADB's sector filter) is never touched, so running
 * this again after a project refresh changes nothing else. Returns how many
 * notices changed.
 */
export async function inheritProjectSectors(
  db: Executor,
  scope: SectorInheritanceScope,
): Promise<number> {
  let within: SQL | undefined;
  if (scope !== 'all') {
    const ids = 'noticeIds' in scope ? scope.noticeIds : scope.projectIds;
    if (ids.length === 0) {
      return 0;
    }
    within = 'noticeIds' in scope ? inArray(notices.id, [...ids]) : inArray(projects.id, [...ids]);
  }
  const changed = await db
    .update(notices)
    .set({ sectors: sql`${projects.sectorKeys}` })
    .from(projects)
    .where(
      and(
        eq(projects.id, notices.projectId),
        eq(projects.source, notices.source),
        sql`cardinality(${notices.sectorLabels}) = 0`,
        sql`${notices.sectors} is distinct from ${projects.sectorKeys}`,
        within,
      ),
    )
    .returning({ id: notices.id });
  return changed.length;
}
