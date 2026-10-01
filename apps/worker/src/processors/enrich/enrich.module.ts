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
  ) {
    this.handlers = queueProcessor('enrich', {
      classify: (payload, context) => classify.handle(payload, context),
      'parse-awards': (payload, context) => awards.handle(payload, context),
      'sync-projects': (payload, context) => projects.handle(payload, context),
      'enrich-websites': (payload, context) => websites.handle(payload, context),
      'enrich-team-leads': (payload, context) => teamLeads.handle(payload, context),
    }).handlers;
  }
}

/** Classification, award parsing and contact enrichment (L-10..L-16). */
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
    EnrichProcessor,
    { provide: queueProcessorToken('enrich'), useExisting: EnrichProcessor },
  ],
})
export class EnrichModule {}
