import { Controller, Get, Param, SerializeOptions } from '@nestjs/common';
import {
  type ConsoleJob,
  consoleJobSchema,
  type ConsoleOverview,
  consoleOverviewSchema,
  type ConsoleQueues,
  consoleQueuesSchema,
  type ConsoleSystem,
  consoleSystemSchema,
} from '@pintell/contracts';
import { type QueueName, queueNameSchema } from '@pintell/jobs';

import {
  AccessRequirements,
  RequireConsoleModule,
} from '../../../common/authz/access.decorators.js';
import { jobIdSchema, JobStatusService } from './job-status.service.js';
import { OverviewService } from './overview.service.js';
import { QueuesService } from './queues.service.js';
import { SystemService } from './system.service.js';

/** Dashboard, system and queue screens (L-44, L-50). Responses are `private, no-store`. */
@Controller('console')
export class OperationsController {
  constructor(
    private readonly overviewService: OverviewService,
    private readonly systemService: SystemService,
    private readonly queuesService: QueuesService,
    // The producer registry declares no job return type; results are parsed, not typed.
    private readonly jobStatus: JobStatusService<void>,
  ) {}

  @Get('overview')
  @RequireConsoleModule('dashboard')
  @SerializeOptions({ schema: consoleOverviewSchema })
  overview(): Promise<ConsoleOverview> {
    return this.overviewService.overview();
  }

  @Get('system')
  @RequireConsoleModule('system')
  @SerializeOptions({ schema: consoleSystemSchema })
  system(): Promise<ConsoleSystem> {
    return this.systemService.status();
  }

  @Get('queues')
  @RequireConsoleModule('queues')
  @SerializeOptions({ schema: consoleQueuesSchema })
  queues(): Promise<ConsoleQueues> {
    return this.queuesService.stats();
  }

  /**
   * One job an operator queued, followed until it ends (a prune dry run, a
   * re-index). Open to every module that can queue such a job: its result is
   * an operational summary, never a payload dump.
   */
  @Get('jobs/:queue/:id')
  @AccessRequirements([
    {
      kind: 'any-of',
      options: [
        { kind: 'console-module', module: 'ingestion' },
        { kind: 'console-module', module: 'index' },
        { kind: 'console-module', module: 'queues' },
      ],
    },
  ])
  @SerializeOptions({ schema: consoleJobSchema })
  job(
    @Param('queue', { schema: queueNameSchema }) queue: QueueName,
    @Param('id', { schema: jobIdSchema }) id: string,
  ): Promise<ConsoleJob> {
    return this.jobStatus.job(queue, id);
  }
}
