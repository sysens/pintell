import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Query,
  SerializeOptions,
} from '@nestjs/common';
import {
  type AiUsage,
  type AiUsageQuery,
  aiUsageQuerySchema,
  aiUsageSchema,
  type ComplianceStatus,
  complianceStatusSchema,
  type ConsoleIndexStatus,
  consoleIndexStatusSchema,
  type ConsoleRadarStatus,
  consoleRadarStatusSchema,
  type JobAccepted,
  jobAcceptedSchema,
  type NeighboursActionBody,
  neighboursActionBodySchema,
  type ReindexActionBody,
  reindexActionBodySchema,
} from '@pintell/contracts';

import { RequireConsoleModule } from '../../../common/authz/access.decorators.js';
import { RateLimit } from '../../../common/rate-limit/rate-limit.policies.js';
import { Actor, type ConsoleActor } from '../shared/actor.js';
import { AiUsageService } from './ai-usage.service.js';
import { IndexActionsService } from './index-actions.service.js';
import { PipelineStatusService } from './pipeline-status.service.js';
import { RadarStatusService } from './radar-status.service.js';

/** Extraction and retrieval-index status screens (safe to poll) and index operations. */
@Controller('console')
export class PipelineController {
  constructor(
    private readonly status: PipelineStatusService,
    private readonly indexActions: IndexActionsService,
    private readonly aiUsageService: AiUsageService,
    private readonly radarStatus: RadarStatusService,
  ) {}

  @Get('compliance')
  @RequireConsoleModule('compliance')
  @SerializeOptions({ schema: complianceStatusSchema })
  compliance(): Promise<ComplianceStatus> {
    return this.status.compliance();
  }

  /** Every model call in the window: counts, failures, tokens and cost. */
  @Get('ai-usage')
  @RequireConsoleModule('compliance')
  @SerializeOptions({ schema: aiUsageSchema })
  aiUsage(@Query({ schema: aiUsageQuerySchema }) query: AiUsageQuery): Promise<AiUsage> {
    return this.aiUsageService.usage(query.days);
  }

  /** The tender risk radar: the daily sweep, stored results and the lists it screens against. */
  @Get('radar')
  @RequireConsoleModule('compliance')
  @SerializeOptions({ schema: consoleRadarStatusSchema })
  radar(): Promise<ConsoleRadarStatus> {
    return this.radarStatus.status();
  }

  @Get('index')
  @RequireConsoleModule('index')
  @SerializeOptions({ schema: consoleIndexStatusSchema })
  index(): Promise<ConsoleIndexStatus> {
    return this.status.index();
  }

  @Post('actions/reindex')
  @RequireConsoleModule('index')
  @HttpCode(HttpStatus.ACCEPTED)
  @RateLimit('console-actions')
  @SerializeOptions({ schema: jobAcceptedSchema })
  reindex(
    @Body({ schema: reindexActionBodySchema }) body: ReindexActionBody,
    @Actor() actor: ConsoleActor,
  ): Promise<JobAccepted> {
    return this.indexActions.reindex(body, actor);
  }

  @Post('actions/neighbours')
  @RequireConsoleModule('index')
  @HttpCode(HttpStatus.ACCEPTED)
  @RateLimit('console-actions')
  @SerializeOptions({ schema: jobAcceptedSchema })
  neighbours(
    @Body({ schema: neighboursActionBodySchema }) body: NeighboursActionBody,
    @Actor() actor: ConsoleActor,
  ): Promise<JobAccepted> {
    return this.indexActions.neighbours(body, actor);
  }
}
