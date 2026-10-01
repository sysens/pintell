import { Injectable } from '@nestjs/common';
import type { EmailSource, NoticeSource, Sector } from '@pintell/contracts';
import type { DatabaseHandle } from '@pintell/db';
import {
  documents,
  documentTexts,
  notices,
  projectDocuments,
  projects,
  projectTeamLeads,
  type TeamLeadLink,
  teamLeads,
} from '@pintell/db/schema';
import { urlKey } from '@pintell/documents/fetch';
import { and, asc, eq, inArray, isNull, sql } from 'drizzle-orm';

import { InjectDatabase } from '../../infrastructure/database/database.module.js';

export interface ProjectRecord {
  readonly id: string;
  readonly source: NoticeSource;
  readonly name: string | null;
  readonly description: string | null;
  readonly country: string | null;
  readonly status: string | null;
  readonly lendingInstrument: string | null;
  readonly implementingAgency: string | null;
  readonly teamLeadRaw: string | null;
  readonly sectors: readonly string[];
  readonly sectorKeys: readonly Sector[];
  readonly themes: readonly string[];
  readonly contactEmail: string | null;
  readonly totalAmountUsd: string | null;
  readonly commitmentAmountUsd: string | null;
  readonly boardApprovalDate: string | null;
  readonly closingDate: string | null;
  readonly esrsReportNo: string | null;
  readonly esrsDate: string | null;
  readonly esrsTitle: string | null;
  readonly esrsPdfUrl: string | null;
  readonly esrsPageUrl: string | null;
  readonly documentsCount: number;
  readonly projectUrl: string | null;
  readonly fetchedAt: Date | null;
  readonly documentsFetchedAt: Date | null;
}

/** A team lead named on a project, with what enrichment stored about them. */
export interface TeamLeadRecord {
  readonly projectId: string;
  readonly position: number;
  /** `team_leads.slug`: the folded name with spaces (`mohini kak`). */
  readonly key: string;
  readonly name: string;
  readonly title: string | null;
  readonly unit: string | null;
  readonly dutyStation: string | null;
  readonly email: string | null;
  readonly emailSource: EmailSource | null;
  readonly profileUrl: string | null;
  readonly links: readonly TeamLeadLink[];
}

export interface ProjectDocumentRecord {
  readonly id: string;
  readonly title: string | null;
  readonly docType: string | null;
  readonly docDate: string | null;
  readonly language: string | null;
  readonly url: string | null;
  readonly pdfUrl: string | null;
  readonly textUrl: string | null;
}

/**
 * How much of a mirrored ESRS is read for its CONTACT POINT block. The block
 * is a few hundred characters near the end; reading 20 000 from the heading
 * keeps a request from loading a whole report to find one section.
 */
const ESRS_WINDOW_CHARS = 20_000;
/** Same heading `esrsContactBlock` looks for (domain/tenders/esrs.ts), case-insensitive. */
const ESRS_HEADING = 'contact\\s+points?';

@Injectable()
export class ProjectsRepository {
  constructor(@InjectDatabase() private readonly database: DatabaseHandle) {}

  async findProject(projectId: string): Promise<ProjectRecord | null> {
    const [row] = await this.database.db
      .select({
        id: projects.id,
        source: projects.source,
        name: projects.name,
        description: projects.description,
        country: projects.country,
        status: projects.status,
        lendingInstrument: projects.lendingInstrument,
        implementingAgency: projects.implementingAgency,
        teamLeadRaw: projects.teamLeadRaw,
        sectors: projects.sectors,
        sectorKeys: projects.sectorKeys,
        themes: projects.themes,
        contactEmail: projects.contactEmail,
        totalAmountUsd: projects.totalAmountUsd,
        commitmentAmountUsd: projects.commitmentAmountUsd,
        boardApprovalDate: projects.boardApprovalDate,
        closingDate: projects.closingDate,
        esrsReportNo: projects.esrsReportNo,
        esrsDate: projects.esrsDate,
        esrsTitle: projects.esrsTitle,
        esrsPdfUrl: projects.esrsPdfUrl,
        esrsPageUrl: projects.esrsPageUrl,
        documentsCount: projects.documentsCount,
        projectUrl: projects.projectUrl,
        fetchedAt: projects.fetchedAt,
        documentsFetchedAt: projects.documentsFetchedAt,
      })
      .from(projects)
      .where(eq(projects.id, projectId))
      .limit(1);
    return row ?? null;
  }

  /** Team leads of several projects in one query, in published order per project. */
  async teamLeadsOf(projectIds: readonly string[]): Promise<TeamLeadRecord[]> {
    if (projectIds.length === 0) {
      return [];
    }
    return this.database.db
      .select({
        projectId: projectTeamLeads.projectId,
        position: projectTeamLeads.position,
        key: teamLeads.slug,
        name: teamLeads.name,
        title: teamLeads.title,
        unit: teamLeads.unit,
        dutyStation: teamLeads.dutyStation,
        email: teamLeads.email,
        emailSource: teamLeads.emailSource,
        profileUrl: teamLeads.profileUrl,
        links: teamLeads.links,
      })
      .from(projectTeamLeads)
      .innerJoin(teamLeads, eq(teamLeads.slug, projectTeamLeads.teamLeadSlug))
      .where(inArray(projectTeamLeads.projectId, [...projectIds]))
      .orderBy(asc(projectTeamLeads.projectId), asc(projectTeamLeads.position));
  }

  /** Newest first, in `project_documents_project_date_idx` order, capped. */
  documentsOf(projectId: string, limit: number): Promise<ProjectDocumentRecord[]> {
    return this.database.db
      .select({
        id: projectDocuments.id,
        title: projectDocuments.title,
        docType: projectDocuments.docType,
        docDate: projectDocuments.docDate,
        language: projectDocuments.language,
        url: projectDocuments.url,
        pdfUrl: projectDocuments.pdfUrl,
        textUrl: projectDocuments.textUrl,
      })
      .from(projectDocuments)
      .where(eq(projectDocuments.projectId, projectId))
      .orderBy(sql`${projectDocuments.docDate} desc nulls last`, asc(projectDocuments.id))
      .limit(limit);
  }

  /**
   * The mirrored ESRS text from its CONTACT POINT heading on, or null while the
   * file is not fetched. Found by the same URL key the harvester registered it
   * under (`urlKey`), through the unique mirrored-URL index.
   */
  async esrsContactText(esrsPdfUrl: string): Promise<string | null> {
    const hash = urlKey(esrsPdfUrl);
    if (hash === null) {
      return null;
    }
    const window = sql<string>`substr(${documentTexts.text}, greatest(regexp_instr(${documentTexts.text}, ${ESRS_HEADING}, 1, 1, 0, 'i'), 1), ${ESRS_WINDOW_CHARS})`;
    const [row] = await this.database.db
      .select({ text: window })
      .from(documents)
      .innerJoin(documentTexts, eq(documentTexts.documentId, documents.id))
      .where(
        and(
          eq(documents.urlHash, hash),
          isNull(documents.ownerOrganizationId),
          eq(documents.status, 'fetched'),
        ),
      )
      .limit(1);
    return row?.text ?? null;
  }

  /** The publisher of the first notice naming this project, or null when none does. */
  async noticeSourceOf(projectId: string): Promise<NoticeSource | null> {
    const [row] = await this.database.db
      .select({ source: notices.source })
      .from(notices)
      .where(eq(notices.projectId, projectId))
      .limit(1);
    return row?.source ?? null;
  }
}
