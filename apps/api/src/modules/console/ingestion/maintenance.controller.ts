import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  SerializeOptions,
} from '@nestjs/common';
import {
  type ClassificationReport,
  classificationReportSchema,
  type ClassifyActionBody,
  classifyActionBodySchema,
  type HarvestActionBody,
  harvestActionBodySchema,
  type HarvestReport,
  harvestReportSchema,
  type JobAccepted,
  jobAcceptedSchema,
  type PruneActionBody,
  pruneActionBodySchema,
} from '@pintell/contracts';

import { RequireConsoleModule } from '../../../common/authz/access.decorators.js';
import { RateLimit } from '../../../common/rate-limit/rate-limit.policies.js';
import { Actor, type ConsoleActor } from '../shared/actor.js';
import { MaintenanceService } from './maintenance.service.js';

/**
 * Pipeline maintenance (legacy management commands `prune_out_of_scope`,
 * `harvest_documents`, `enrich_tenders`): triggers and coverage reports.
 */
@Controller('console')
@RequireConsoleModule('ingestion')
export class MaintenanceController {
  constructor(private readonly maintenance: MaintenanceService) {}

  @Post('actions/prune')
  @HttpCode(HttpStatus.ACCEPTED)
  @RateLimit('console-actions')
  @SerializeOptions({ schema: jobAcceptedSchema })
  prune(
    @Body({ schema: pruneActionBodySchema }) body: PruneActionBody,
    @Actor() actor: ConsoleActor,
  ): Promise<JobAccepted> {
    return this.maintenance.prune(body, actor);
  }

  @Post('actions/harvest')
  @HttpCode(HttpStatus.ACCEPTED)
  @RateLimit('console-actions')
  @SerializeOptions({ schema: jobAcceptedSchema })
  harvest(
    @Body({ schema: harvestActionBodySchema }) body: HarvestActionBody,
    @Actor() actor: ConsoleActor,
  ): Promise<JobAccepted> {
    return this.maintenance.harvest(body, actor);
  }

  @Post('actions/classify')
  @HttpCode(HttpStatus.ACCEPTED)
  @RateLimit('console-actions')
  @SerializeOptions({ schema: jobAcceptedSchema })
  classify(
    @Body({ schema: classifyActionBodySchema }) body: ClassifyActionBody,
    @Actor() actor: ConsoleActor,
  ): Promise<JobAccepted> {
    return this.maintenance.classify(body, actor);
  }

  @Get('harvest')
  @SerializeOptions({ schema: harvestReportSchema })
  harvestReport(): Promise<HarvestReport> {
    return this.maintenance.harvestReport();
  }

  @Get('classification')
  @SerializeOptions({ schema: classificationReportSchema })
  classificationReport(): Promise<ClassificationReport> {
    return this.maintenance.classificationReport();
  }
}
