import { Injectable } from '@nestjs/common';
import {
  RADAR_RULES_VERSION,
  type RadarNoticeLevels,
  radarResultSchema,
  radarSourcesSchema,
  type RadarResult,
  type RadarSources,
} from '@pintell/contracts';
import type { DatabaseHandle } from '@pintell/db';
import { noticeRadars, notices, projectRadars, projects } from '@pintell/db/schema';
import { and, desc, eq, sql } from 'drizzle-orm';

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

/** High notices a project page links to; the tender list filters for the rest. */
const HIGH_SHOWN = 5;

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

  /** The project's notices by the top level of their current radar, and the newest high ones. */
  async noticeLevels(projectId: string): Promise<RadarNoticeLevels> {
    const current = and(
      eq(noticeRadars.projectId, projectId),
      eq(noticeRadars.rulesVersion, RADAR_RULES_VERSION),
    );
    const [levels, high] = await Promise.all([
      this.database.db
        .select({ level: noticeRadars.topSeverity, count: sql<number>`count(*)::int` })
        .from(noticeRadars)
        .where(current)
        .groupBy(noticeRadars.topSeverity),
      this.database.db
        .select({ id: notices.id, title: notices.title })
        .from(noticeRadars)
        .innerJoin(notices, eq(notices.id, noticeRadars.noticeId))
        .where(and(current, eq(noticeRadars.topSeverity, 'high')))
        .orderBy(sql`${notices.noticeDate} desc nulls last`, desc(notices.id))
        .limit(HIGH_SHOWN),
    ]);
    const counts = { high: 0, medium: 0, low: 0, info: 0 };
    for (const row of levels) {
      if (row.level !== null) {
        counts[row.level] = row.count;
      }
    }
    return {
      checked: levels.reduce((sum, row) => sum + row.count, 0),
      counts,
      high,
    };
  }
}
