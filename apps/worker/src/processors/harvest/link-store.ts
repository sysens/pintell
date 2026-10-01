import { type Database, registerDocumentLinks, storedDocumentBytes } from '@pintell/db';
import {
  documents,
  isHarvestQueued,
  isOpportunityNotice,
  notices,
  projectDocuments,
  projects,
} from '@pintell/db/schema';
import { Inject, Injectable } from '@nestjs/common';
import {
  and,
  arrayOverlaps,
  asc,
  desc,
  eq,
  gte,
  inArray,
  isNotNull,
  isNull,
  lte,
  or,
  type SQL,
  sql,
} from 'drizzle-orm';

import { PROCUREMENT_PLAN_DOC_TYPE, READABLE_PROJECT_DOC_TYPES } from '@pintell/sources/worldbank';

import { DATABASE } from '../../infra/tokens.js';
import type { LinkRegistration } from './document-links.js';

/** Which project documents discovery may register. */
export interface ProjectLinkScope {
  /** `HARVEST_PROJECT_DOCUMENTS`: off, the ESRS alone (the contact tiers read it). */
  readonly projectDocuments: boolean;
  /** Focus countries; null for every country. */
  readonly members: readonly string[] | null;
  readonly now: Date;
}

/** A notice this recent still makes its project's documents worth reading. */
const RECENT_NOTICE_DAYS = 90;

export interface ProjectLink {
  readonly url: string;
  readonly title: string | null;
  readonly kind: 'esrs' | 'project_doc';
}

/** Discovery's reads and writes (L-17, L-18 registration half). */
export abstract class LinkStore {
  /** Open opportunities with a body, newest change first; restricted to `members` when known. */
  abstract openNoticeBodies(
    limit: number,
    now: Date,
    members: readonly string[] | null,
  ): Promise<{ readonly id: string; readonly bodyHtml: string }[]>;
  /** Registers documents (keeping the most specific kind) and links them to `noticeId`; returns how many were new. */
  abstract register(links: readonly LinkRegistration[], noticeId: string | null): Promise<number>;
  /**
   * ESRS files no document row covers yet and, when `scope.projectDocuments`
   * is on, the readable documents of focus projects with an open or recent
   * notice: the ESRS first, then procurement plans, then newest first.
   */
  abstract unregisteredProjectLinks(limit: number, scope: ProjectLinkScope): Promise<ProjectLink[]>;
  /** Bytes the stored documents take (`storedDocumentBytes`). */
  abstract storedBytes(): Promise<number>;
  /** Mirrored documents due for a fetch: never tried first, then retries by due time. */
  abstract dueDocuments(
    limit: number,
    now: Date,
  ): Promise<{ readonly id: string; readonly url: string }[]>;
}

const MIRRORED = sql`${documents.ownerOrganizationId} is null`;

/**
 * `url_hash` computed in SQL for the anti-join. It equals `urlKey` whenever
 * the stored URL is already in normalised form, which the Bank's own document
 * URLs are; one that is not is re-offered and recognised by `register`.
 */
/** `YYYY-MM-DD` of an instant, for a `date` column. */
function isoDay(at: Date): string {
  return at.toISOString().slice(0, 10);
}

function sqlUrlHash(column: SQL): SQL {
  return sql`encode(sha256(convert_to(${column}, 'UTF8')), 'hex')`;
}

@Injectable()
export class DrizzleLinkStore extends LinkStore {
  constructor(@Inject(DATABASE) private readonly db: Database) {
    super();
  }

  async openNoticeBodies(
    limit: number,
    now: Date,
    members: readonly string[] | null,
  ): Promise<{ readonly id: string; readonly bodyHtml: string }[]> {
    const rows = await this.db
      .select({ id: notices.id, bodyHtml: notices.bodyHtml })
      .from(notices)
      .where(
        and(
          isOpportunityNotice(),
          gte(notices.deadlineAt, now),
          isNotNull(notices.bodyHtml),
          members === null ? undefined : arrayOverlaps(notices.countries, [...members]),
        ),
      )
      .orderBy(desc(notices.updatedAt))
      .limit(limit);
    return rows.flatMap((row) =>
      row.bodyHtml === null ? [] : [{ id: row.id, bodyHtml: row.bodyHtml }],
    );
  }

  async register(links: readonly LinkRegistration[], noticeId: string | null): Promise<number> {
    if (links.length === 0) {
      return 0;
    }
    const registered = await this.db.transaction((tx) =>
      registerDocumentLinks(tx, links, noticeId),
    );
    return registered.createdIds.length;
  }

  async unregisteredProjectLinks(limit: number, scope: ProjectLinkScope): Promise<ProjectLink[]> {
    const unregistered = (url: SQL): SQL =>
      sql`not exists (select 1 from ${documents} where ${documents.urlHash} = ${sqlUrlHash(url)} and ${MIRRORED})`;
    // The ESRS first: it is the file the contact tiers read by name, and it
    // must not wait behind the twelfth revision of a procurement plan.
    const esrs = await this.db
      .select({ url: projects.esrsPdfUrl, title: projects.esrsTitle })
      .from(projects)
      .where(and(isNotNull(projects.esrsPdfUrl), unregistered(sql`${projects.esrsPdfUrl}`)))
      .orderBy(asc(projects.id))
      .limit(limit);
    const remaining = limit - esrs.length;
    const recent = new Date(scope.now.getTime() - RECENT_NOTICE_DAYS * 86_400_000);
    const liveNotice = and(
      eq(notices.projectId, projectDocuments.projectId),
      or(gte(notices.deadlineAt, scope.now), gte(notices.noticeDate, isoDay(recent))),
      scope.members === null ? undefined : arrayOverlaps(notices.countries, [...scope.members]),
    );
    const docs =
      remaining <= 0 || !scope.projectDocuments
        ? []
        : await this.db
            .select({ url: projectDocuments.pdfUrl, title: projectDocuments.title })
            .from(projectDocuments)
            .where(
              and(
                isNotNull(projectDocuments.pdfUrl),
                inArray(projectDocuments.docType, [...READABLE_PROJECT_DOC_TYPES]),
                sql`exists (select 1 from ${notices} where ${liveNotice})`,
                unregistered(sql`${projectDocuments.pdfUrl}`),
              ),
            )
            .orderBy(
              sql`(${projectDocuments.docType} = ${PROCUREMENT_PLAN_DOC_TYPE}) desc`,
              sql`${projectDocuments.docDate} desc nulls last`,
              asc(projectDocuments.id),
            )
            .limit(remaining);
    return [
      ...esrs.flatMap((row) =>
        row.url === null ? [] : [{ url: row.url, title: row.title, kind: 'esrs' as const }],
      ),
      ...docs.flatMap((row) =>
        row.url === null ? [] : [{ url: row.url, title: row.title, kind: 'project_doc' as const }],
      ),
    ];
  }

  storedBytes(): Promise<number> {
    return storedDocumentBytes(this.db);
  }

  async dueDocuments(
    limit: number,
    now: Date,
  ): Promise<{ readonly id: string; readonly url: string }[]> {
    const rows = await this.db
      .select({ id: documents.id, url: documents.url })
      .from(documents)
      .where(
        and(
          isHarvestQueued(),
          or(isNull(documents.nextAttemptAt), lte(documents.nextAttemptAt, now)),
        ),
      )
      .orderBy(sql`${documents.nextAttemptAt} asc nulls first`)
      .limit(limit);
    return rows.flatMap((row) => (row.url === null ? [] : [{ id: row.id, url: row.url }]));
  }
}
