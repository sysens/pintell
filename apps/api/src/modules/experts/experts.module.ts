import { Module } from '@nestjs/common';

import { ComplianceModule } from '../compliance/compliance.module.js';
import { DirectoryRepository } from './directory.repository.js';
import { ExpertProfileRepository } from './expert-profile.repository.js';
import { ExpertsController, TenderExpertsController } from './experts.controller.js';
import { ExpertsService } from './experts.service.js';
import { FacetsRepository } from './facets.repository.js';
import { TenderExpertsService } from './tender-experts.service.js';

/** Expert directory reads and the tender expert panel (L-55, L-56). */
@Module({
  imports: [ComplianceModule],
  controllers: [ExpertsController, TenderExpertsController],
  providers: [
    DirectoryRepository,
    ExpertProfileRepository,
    FacetsRepository,
    ExpertsService,
    TenderExpertsService,
  ],
})
export class ExpertsModule {}
