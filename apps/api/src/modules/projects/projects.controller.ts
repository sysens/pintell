import { Controller, Get, Param, Req, SerializeOptions } from '@nestjs/common';
import { type ProjectResponse, projectIdSchema, projectResponseSchema } from '@pintell/contracts';
import type { FastifyRequest } from 'fastify';

import { RequireOrganization } from '../../common/authz/access.decorators.js';
import { ProjectsService } from './projects.service.js';

/** `GET /v1/projects/:id` — members (L-57 project block, L-59 project page). */
@Controller('projects')
@RequireOrganization()
export class ProjectsController {
  constructor(private readonly projects: ProjectsService) {}

  @Get(':id')
  @SerializeOptions({ schema: projectResponseSchema })
  detail(
    @Param('id', { schema: projectIdSchema }) id: string,
    @Req() request: FastifyRequest,
  ): Promise<ProjectResponse> {
    return this.projects.detail(id, request.id);
  }
}
