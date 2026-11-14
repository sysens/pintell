import { Module } from '@nestjs/common';

import { ComplianceModule } from '../compliance/compliance.module.js';
import { DocumentsModule } from '../documents/documents.module.js';
import { DirectoryRepository } from './directory.repository.js';
import { ExpertProfileRepository } from './expert-profile.repository.js';
import { ExpertsController, TenderExpertsController } from './experts.controller.js';
import { ExpertsService } from './experts.service.js';
import { FacetsRepository } from './facets.repository.js';
import { ExpertSearchesController } from './search/expert-searches.controller.js';
import { ExpertSearchesRepository } from './search/expert-searches.repository.js';
import { ExpertSearchesService } from './search/expert-searches.service.js';
import { TenderExpertsService } from './tender-experts.service.js';

/**
 * Expert directory reads, the tender expert panel (L-55, L-56) and an
 * organization's expert searches over a tender document of its own.
 */
@Module({
  imports: [ComplianceModule, DocumentsModule],
  controllers: [ExpertsController, TenderExpertsController, ExpertSearchesController],
  providers: [
    DirectoryRepository,
    ExpertProfileRepository,
    FacetsRepository,
    ExpertsService,
    TenderExpertsService,
    ExpertSearchesRepository,
    ExpertSearchesService,
  ],
})
export class ExpertsModule {}
