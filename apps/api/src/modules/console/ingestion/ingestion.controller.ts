import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
  SerializeOptions,
} from '@nestjs/common';
import {
  type ArchiveProgress,
  archiveProgressSchema,
  type BackfillActionBody,
  backfillActionBodySchema,
  type EnrichActionBody,
  enrichActionBodySchema,
  type ExtractActionBody,
  extractActionBodySchema,
  type JobAccepted,
  jobAcceptedSchema,
  type Partition,
  type PartitionListQuery,
  partitionListQuerySchema,
  type PartitionListResponse,
  partitionListResponseSchema,
  type PartitionRescanResponse,
  partitionRescanResponseSchema,
  type PartitionRunBody,
  partitionRunBodySchema,
  partitionSchema,
  type SyncActionBody,
  syncActionBodySchema,
  type SyncRunListQuery,
  syncRunListQuerySchema,
  type SyncRunListResponse,
  syncRunListResponseSchema,
} from '@pintell/contracts';
import { z } from 'zod';

import { RequireConsoleModule } from '../../../common/authz/access.decorators.js';
import { RateLimit } from '../../../common/rate-limit/rate-limit.policies.js';
import { Actor, type ConsoleActor } from '../shared/actor.js';
import { ActionsService } from './actions.service.js';
import { IngestionService } from './ingestion.service.js';

/** Partition keys are `recent`, `country:<name>`, `country:<name>|method:<code>`. */
const partitionIdSchema = z.string().trim().min(1).max(200);

/** Sync runs, archive partitions and manual triggers (L-08, L-45). */
@Controller('console')
@RequireConsoleModule('ingestion')
export class IngestionController {
  constructor(
    private readonly ingestion: IngestionService,
    private readonly actions: ActionsService,
  ) {}

  @Get('sync-runs')
  @SerializeOptions({ schema: syncRunListResponseSchema })
  syncRuns(
    @Query({ schema: syncRunListQuerySchema }) query: SyncRunListQuery,
  ): Promise<SyncRunListResponse> {
    return this.ingestion.syncRuns(query);
  }

  @Get('partitions')
  @SerializeOptions({ schema: partitionListResponseSchema })
  partitions(
    @Query({ schema: partitionListQuerySchema }) query: PartitionListQuery,
  ): Promise<PartitionListResponse> {
    return this.ingestion.partitions(query);
  }

  @Get('partitions/summary')
  @SerializeOptions({ schema: archiveProgressSchema })
  archive(): Promise<ArchiveProgress> {
    return this.ingestion.archive();
  }

  @Post('partitions/rescan')
  @HttpCode(HttpStatus.OK)
  @RateLimit('console-actions')
  @SerializeOptions({ schema: partitionRescanResponseSchema })
  rescan(@Actor() actor: ConsoleActor): Promise<PartitionRescanResponse> {
    return this.ingestion.rescan(actor);
  }

  @Post('partitions/:id/reset')
  @HttpCode(HttpStatus.OK)
  @RateLimit('console-actions')
  @SerializeOptions({ schema: partitionSchema })
  reset(
    @Param('id', { schema: partitionIdSchema }) id: string,
    @Actor() actor: ConsoleActor,
  ): Promise<Partition> {
    return this.ingestion.reset(id, actor);
  }

  @Post('partitions/:id/run')
  @HttpCode(HttpStatus.ACCEPTED)
  @RateLimit('console-actions')
  @SerializeOptions({ schema: jobAcceptedSchema })
  run(
    @Param('id', { schema: partitionIdSchema }) id: string,
    @Body({ schema: partitionRunBodySchema }) body: PartitionRunBody,
    @Actor() actor: ConsoleActor,
  ): Promise<JobAccepted> {
    return this.ingestion.run(id, body, actor);
  }

  @Post('actions/sync')
  @HttpCode(HttpStatus.ACCEPTED)
  @RateLimit('console-actions')
  @SerializeOptions({ schema: jobAcceptedSchema })
  sync(
    @Body({ schema: syncActionBodySchema }) body: SyncActionBody,
    @Actor() actor: ConsoleActor,
  ): Promise<JobAccepted> {
    return this.actions.sync(body, actor);
  }

  @Post('actions/backfill')
  @HttpCode(HttpStatus.ACCEPTED)
  @RateLimit('console-actions')
  @SerializeOptions({ schema: jobAcceptedSchema })
  backfill(
    @Body({ schema: backfillActionBodySchema }) body: BackfillActionBody,
    @Actor() actor: ConsoleActor,
  ): Promise<JobAccepted> {
    return this.actions.backfill(body, actor);
  }

  @Post('actions/enrich')
  @HttpCode(HttpStatus.ACCEPTED)
  @RateLimit('console-actions')
  @SerializeOptions({ schema: jobAcceptedSchema })
  enrich(
    @Body({ schema: enrichActionBodySchema }) body: EnrichActionBody,
    @Actor() actor: ConsoleActor,
  ): Promise<JobAccepted> {
    return this.actions.enrich(body, actor);
  }

  @Post('actions/extract')
  @HttpCode(HttpStatus.ACCEPTED)
  @RateLimit('console-actions')
  @SerializeOptions({ schema: jobAcceptedSchema })
  extract(
    @Body({ schema: extractActionBodySchema }) body: ExtractActionBody,
    @Actor() actor: ConsoleActor,
  ): Promise<JobAccepted> {
    return this.actions.extract(body, actor);
  }

  /** Reads every bank's logo from its own site again, without waiting for the weekly run. */
  @Post('actions/source-logos')
  @HttpCode(HttpStatus.ACCEPTED)
  @RateLimit('console-actions')
  @SerializeOptions({ schema: jobAcceptedSchema })
  sourceLogos(@Actor() actor: ConsoleActor): Promise<JobAccepted> {
    return this.actions.sourceLogos(actor);
  }
}
