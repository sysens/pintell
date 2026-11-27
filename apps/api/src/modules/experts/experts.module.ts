import { Module } from '@nestjs/common';

import { ComplianceModule } from '../compliance/compliance.module.js';
import { DocumentsModule } from '../documents/documents.module.js';
import { ModelsModule } from '../models/models.module.js';
import { DirectoryRepository } from './directory.repository.js';
import { ExpertProfileRepository } from './expert-profile.repository.js';
import { ExpertsController, TenderExpertsController } from './experts.controller.js';
import { ExpertsService } from './experts.service.js';
import { FacetsRepository } from './facets.repository.js';
import { ExpertLookupController } from './lookup/expert-lookup.controller.js';
import { ExpertLookupRepository } from './lookup/expert-lookup.repository.js';
import { ExpertLookupService } from './lookup/expert-lookup.service.js';
import { ExpertEvidenceRepository } from './search/expert-evidence.repository.js';
import { ExpertEvidenceService } from './search/expert-evidence.service.js';
import { ExpertSearchesController } from './search/expert-searches.controller.js';
import { ExpertSearchesRepository } from './search/expert-searches.repository.js';
import { ExpertSearchesService } from './search/expert-searches.service.js';
import { SeatPools } from './search/seat-pools.js';
import { TenderExpertsService } from './tender-experts.service.js';

/**
 * Expert directory reads, the tender expert panel (L-55, L-56), an
 * organization's expert searches over a tender document of its own, and the
 * lookup of an expert's present work and contacts.
 */
@Module({
  imports: [ComplianceModule, DocumentsModule, ModelsModule],
  controllers: [
    ExpertsController,
    TenderExpertsController,
    ExpertSearchesController,
    ExpertLookupController,
  ],
  providers: [
    DirectoryRepository,
    ExpertProfileRepository,
    FacetsRepository,
    ExpertsService,
    TenderExpertsService,
    ExpertSearchesRepository,
    ExpertEvidenceRepository,
    SeatPools,
    ExpertSearchesService,
    ExpertEvidenceService,
    ExpertLookupRepository,
    ExpertLookupService,
  ],
})
export class ExpertsModule {}
