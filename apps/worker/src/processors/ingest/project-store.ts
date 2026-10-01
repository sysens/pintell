import type { Database } from '@pintell/db';
import { excluded, inheritProjectSectors } from '@pintell/db';
import { projectDocuments, projects, projectTeamLeads, teamLeads } from '@pintell/db/schema';
import { PATTERN_EMAIL_CONFIDENCE } from '@pintell/domain/tenders';
import type { StaffPageLookup } from '@pintell/sources/worldbank';
import { Inject, Injectable } from '@nestjs/common';
import { and, eq, inArray, isNull, lt, or, sql } from 'drizzle-orm';

import { DATABASE } from '../../infra/tokens.js';
import type { NamedTeamLead, ProjectDocumentInsert, ProjectUpdate } from './project-rows.js';

/** One project's mirror (L-05, L-06). */
export abstract class ProjectStore {
  /** Consecutive failures so far, or null for a project never attempted. */
  abstract errorCount(projectId: string): Promise<number | null>;
  abstract save(
    projectId: string,
    project: ProjectUpdate,
    documents: readonly ProjectDocumentInsert[],
    leads: readonly NamedTeamLead[] | null,
  ): Promise<void>;
  /** Of `keys`, the team leads whose staff page was never checked or checked before `staleBefore`. */
  abstract staffCheckDue(keys: readonly string[], staleBefore: Date): Promise<string[]>;
  abstract saveStaffLookup(key: string, lookup: StaffPageLookup, now: Date): Promise<void>;
}

@Injectable()
export class DrizzleProjectStore extends ProjectStore {
  constructor(@Inject(DATABASE) private readonly db: Database) {
    super();
  }

  async errorCount(projectId: string): Promise<number | null> {
    const [row] = await this.db
      .select({ errorCount: projects.errorCount })
      .from(projects)
      .where(eq(projects.id, projectId));
    return row?.errorCount ?? null;
  }

  async save(
    projectId: string,
    project: ProjectUpdate,
    documents: readonly ProjectDocumentInsert[],
    leads: readonly NamedTeamLead[] | null,
  ): Promise<void> {
    await this.db.transaction(async (tx) => {
      await tx
        .insert(projects)
        .values({ ...project, id: projectId })
        .onConflictDoUpdate({ target: projects.id, set: project });
      await inheritProjectSectors(tx, { projectIds: [projectId] });
      if (documents.length > 0) {
        const d = projectDocuments;
        await tx
          .insert(d)
          .values([...documents])
          .onConflictDoUpdate({
            target: d.id,
            set: {
              title: excluded(d.title),
              docType: excluded(d.docType),
              docDate: excluded(d.docDate),
              url: excluded(d.url),
              pdfUrl: excluded(d.pdfUrl),
              textUrl: excluded(d.textUrl),
              language: excluded(d.language),
              fetchedAt: excluded(d.fetchedAt),
            },
          });
      }
      if (leads === null) {
        return;
      }
      if (leads.length > 0) {
        // A person is enriched once, across projects; only a missing address
        // is filled with the pattern, never one already verified.
        await tx
          .insert(teamLeads)
          .values(
            leads.map((lead) => ({
              slug: lead.key,
              name: lead.name,
              email: lead.patternEmail,
              emailSource: lead.patternEmail === null ? null : ('pattern' as const),
              emailConfidence: lead.patternEmail === null ? null : PATTERN_EMAIL_CONFIDENCE,
            })),
          )
          .onConflictDoUpdate({
            target: teamLeads.slug,
            set: {
              email: excluded(teamLeads.email),
              emailSource: excluded(teamLeads.emailSource),
              emailConfidence: excluded(teamLeads.emailConfidence),
            },
            setWhere: sql`${teamLeads.email} is null and excluded.email is not null`,
          });
      }
      // The published order is the truth: links are replaced, not merged.
      await tx.delete(projectTeamLeads).where(eq(projectTeamLeads.projectId, projectId));
      if (leads.length > 0) {
        await tx.insert(projectTeamLeads).values(
          leads.map((lead) => ({
            projectId,
            teamLeadSlug: lead.key,
            position: lead.position,
          })),
        );
      }
    });
  }

  async staffCheckDue(keys: readonly string[], staleBefore: Date): Promise<string[]> {
    if (keys.length === 0) {
      return [];
    }
    const rows = await this.db
      .select({ slug: teamLeads.slug })
      .from(teamLeads)
      .where(
        and(
          inArray(teamLeads.slug, [...keys]),
          or(isNull(teamLeads.bankPageCheckedAt), lt(teamLeads.bankPageCheckedAt, staleBefore)),
        ),
      );
    return rows.map((row) => row.slug);
  }

  async saveStaffLookup(key: string, lookup: StaffPageLookup, now: Date): Promise<void> {
    if (lookup.status === 'failed') {
      return;
    }
    const set =
      lookup.status === 'found'
        ? {
            // First-party (the Bank's own page) outranks anything a search found.
            title: lookup.title === '' ? null : lookup.title,
            bio: lookup.bio === '' ? null : lookup.bio,
            photoUrl: lookup.photoUrl === '' ? null : lookup.photoUrl,
            bankPageUrl: lookup.url,
            bankPageCheckedAt: now,
          }
        : { bankPageUrl: null, bankPageCheckedAt: now };
    await this.db.update(teamLeads).set(set).where(eq(teamLeads.slug, key));
  }
}
