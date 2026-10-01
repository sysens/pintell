import { Module } from '@nestjs/common';

import { CatalogModule } from '../catalog/catalog.module.js';
import { TeamLeadsController } from './team-leads.controller.js';
import { TeamLeadsRepository } from './team-leads.repository.js';
import { TeamLeadsService } from './team-leads.service.js';

@Module({
  imports: [CatalogModule],
  controllers: [TeamLeadsController],
  providers: [TeamLeadsRepository, TeamLeadsService],
})
export class TeamLeadsModule {}
