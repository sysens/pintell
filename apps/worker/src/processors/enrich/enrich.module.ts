import { Injectable, Module } from '@nestjs/common';

import {
  type BoundHandler,
  type QueueProcessor,
  queueProcessor,
  queueProcessorToken,
} from '../../runtime/handler.js';
import { AwardStore, DrizzleAwardStore } from './award-store.js';
import { ClassifyStore, DrizzleClassifyStore } from './classify-store.js';
import { ClassifyHandler } from './classify.handler.js';
import {
  DrizzleTeamLeadStore,
  EnrichTeamLeadsHandler,
  TeamLeadStore,
} from './enrich-team-leads.handler.js';
import {
  DrizzleWebsiteStore,
  EnrichWebsitesHandler,
  WebsiteStore,
} from './enrich-websites.handler.js';
import type { WorkerSettings } from '../../config/env.js';
import { WORKER_SETTINGS } from '../../infra/tokens.js';
import { RadarProjectHandler } from '../radar/radar-project.handler.js';
import { HttpRadarSources, RadarSources } from '../radar/radar-sources.js';
import {
  RadarNoticesHandler,
  RadarSweepHandler,
  RefreshPanelCasesHandler,
} from '../radar/radar-sweeps.handler.js';
import { ParseAwardsHandler } from './parse-awards.handler.js';
import {
  DrizzleProjectSweepStore,
  ProjectSweepStore,
  SyncProjectsHandler,
} from './sync-projects.handler.js';

@Injectable()
export class EnrichProcessor implements QueueProcessor {
  readonly queue = 'enrich';
  readonly handlers: ReadonlyMap<string, BoundHandler>;

  constructor(
    classify: ClassifyHandler,
    awards: ParseAwardsHandler,
    projects: SyncProjectsHandler,
    websites: EnrichWebsitesHandler,
    teamLeads: EnrichTeamLeadsHandler,
    radarProject: RadarProjectHandler,
    radarNotices: RadarNoticesHandler,
    radarSweep: RadarSweepHandler,
    panelCases: RefreshPanelCasesHandler,
  ) {
    this.handlers = queueProcessor('enrich', {
      classify: (payload, context) => classify.handle(payload, context),
      'parse-awards': (payload, context) => awards.handle(payload, context),
      'sync-projects': (payload, context) => projects.handle(payload, context),
      'enrich-websites': (payload, context) => websites.handle(payload, context),
      'enrich-team-leads': (payload, context) => teamLeads.handle(payload, context),
      'radar-project': (payload, context) => radarProject.handle(payload, context),
      'radar-notices': (payload, context) => radarNotices.handle(payload, context),
      'radar-sweep': (payload, context) => radarSweep.handle(payload, context),
      'refresh-panel-cases': (payload, context) => panelCases.handle(payload, context),
    }).handlers;
  }
}

/** Classification, award parsing, contact enrichment (L-10..L-16) and the tender risk radar. */
@Module({
  providers: [
    { provide: ClassifyStore, useClass: DrizzleClassifyStore },
    { provide: AwardStore, useClass: DrizzleAwardStore },
    { provide: ProjectSweepStore, useClass: DrizzleProjectSweepStore },
    { provide: WebsiteStore, useClass: DrizzleWebsiteStore },
    { provide: TeamLeadStore, useClass: DrizzleTeamLeadStore },
    ClassifyHandler,
    ParseAwardsHandler,
    SyncProjectsHandler,
    EnrichWebsitesHandler,
    EnrichTeamLeadsHandler,
    {
      provide: RadarSources,
      useFactory: (settings: WorkerSettings) => new HttpRadarSources(settings.userAgent),
      inject: [WORKER_SETTINGS],
    },
    RadarProjectHandler,
    RadarNoticesHandler,
    RadarSweepHandler,
    RefreshPanelCasesHandler,
    EnrichProcessor,
    { provide: queueProcessorToken('enrich'), useExisting: EnrichProcessor },
  ],
})
export class EnrichModule {}
