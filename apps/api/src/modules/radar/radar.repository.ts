import { Injectable } from '@nestjs/common';
import {
  radarResultSchema,
  radarSourcesSchema,
  type RadarResult,
  type RadarSources,
} from '@pintell/contracts';
import type { DatabaseHandle } from '@pintell/db';
import { noticeRadars, notices, projectRadars, projects } from '@pintell/db/schema';
import { eq } from 'drizzle-orm';

import { InjectDatabase } from '../../infrastructure/database/database.module.js';

export interface StoredNoticeRadar {
  readonly source: string;
  readonly projectId: string | null;
  readonly results: RadarResult[] | null;
  readonly rulesVersion: number | null;
  readonly computedAt: Date | null;
}

export interface StoredProjectRadar {
  readonly results: RadarResult[];
  readonly sources: RadarSources;
  readonly rulesVersion: number;
  readonly computedAt: Date;
}

const results = radarResultSchema.array();

/** Reads the radar rows the worker stores (docs/RADAR.md); validates the JSONB it serves. */
@Injectable()
export class RadarRepository {
  constructor(@InjectDatabase() private readonly database: DatabaseHandle) {}

  /** The notice's source and project, with its radar when one was computed; null for no such notice. */
  async notice(noticeId: string): Promise<StoredNoticeRadar | null> {
    const [row] = await this.database.db
      .select({
        source: notices.source,
        projectId: notices.projectId,
        results: noticeRadars.results,
        rulesVersion: noticeRadars.rulesVersion,
        computedAt: noticeRadars.computedAt,
      })
      .from(notices)
      .leftJoin(noticeRadars, eq(noticeRadars.noticeId, notices.id))
      .where(eq(notices.id, noticeId));
    if (row === undefined) {
      return null;
    }
    return { ...row, results: row.results === null ? null : results.parse(row.results) };
  }

  /** The bank a project belongs to; null for a project Pintell does not hold. */
  async projectSource(projectId: string): Promise<string | null> {
    const [row] = await this.database.db
      .select({ source: projects.source })
      .from(projects)
      .where(eq(projects.id, projectId));
    return row?.source ?? null;
  }

  async project(projectId: string): Promise<StoredProjectRadar | null> {
    const [row] = await this.database.db
      .select()
      .from(projectRadars)
      .where(eq(projectRadars.projectId, projectId));
    if (row === undefined) {
      return null;
    }
    return {
      results: results.parse(row.results),
      sources: radarSourcesSchema.parse(row.sources),
      rulesVersion: row.rulesVersion,
      computedAt: row.computedAt,
    };
  }
}
