import { Injectable, NotFoundException } from '@nestjs/common';
import type { ProjectRadarResponse, TenderRadarResponse } from '@pintell/contracts';
import { RADAR_RULES_VERSION } from '@pintell/domain/radar';

import { RadarRepository } from './radar.repository.js';

const EMPTY_SOURCES = {
  noticesCompared: 0,
  awardsCompared: 0,
  sanctionsFetchedAt: null,
  isrDate: null,
  isrSequence: null,
  panelFetchedAt: null,
};

/**
 * One notice's radar: its own and its award's results, followed by its
 * project's buyer-history and health results. A row computed under older
 * rules is "pending" (the next run replaces it), never shown as current; a
 * project row in that state is left out and said to be pending.
 */
@Injectable()
export class RadarService {
  constructor(private readonly radar: RadarRepository) {}

  async forNotice(noticeId: string): Promise<TenderRadarResponse> {
    const notice = await this.radar.notice(noticeId);
    if (notice === null) {
      throw new NotFoundException();
    }
    if (notice.source !== 'worldbank') {
      return { state: 'unsupported' };
    }
    if (
      notice.results === null ||
      notice.computedAt === null ||
      notice.rulesVersion !== RADAR_RULES_VERSION
    ) {
      return { state: 'pending' };
    }
    const project = notice.projectId === null ? null : await this.radar.project(notice.projectId);
    const current =
      project !== null && project.rulesVersion === RADAR_RULES_VERSION ? project : null;
    return {
      state: 'ready',
      computedAt: notice.computedAt.toISOString(),
      rulesVersion: RADAR_RULES_VERSION,
      projectId: notice.projectId,
      results: [...notice.results, ...(current?.results ?? [])],
      sources: current?.sources ?? EMPTY_SOURCES,
      projectPending: notice.projectId !== null && current === null,
    };
  }

  /**
   * One project's radar: the buyer's record and the project's health. A
   * project of another bank is `unsupported`; one the radar has not run on
   * under the current rules is `pending`.
   */
  async forProject(projectId: string): Promise<ProjectRadarResponse> {
    const source = await this.radar.projectSource(projectId);
    if (source === null) {
      throw new NotFoundException();
    }
    if (source !== 'worldbank') {
      return { state: 'unsupported' };
    }
    const row = await this.radar.project(projectId);
    if (row?.rulesVersion !== RADAR_RULES_VERSION) {
      return { state: 'pending' };
    }
    return {
      state: 'ready',
      computedAt: row.computedAt.toISOString(),
      rulesVersion: RADAR_RULES_VERSION,
      projectId,
      results: row.results,
      sources: row.sources,
    };
  }
}
