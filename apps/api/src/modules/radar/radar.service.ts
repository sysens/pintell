import { Injectable, NotFoundException } from '@nestjs/common';
import type { TenderRadarResponse } from '@pintell/contracts';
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
 * rules is "pending" (the next run replaces it), never shown as current.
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
    };
  }
}
