import { Module } from '@nestjs/common';

import { AwardsModule } from '../awards/awards.module.js';
import { CatalogModule } from '../catalog/catalog.module.js';
import { ProjectsModule } from '../projects/projects.module.js';
import { TenderAuthoritiesRepository } from './tender-authorities.repository.js';
import { TenderAuthoritiesService } from './tender-authorities.service.js';
import { TenderDetailRepository } from './tender-detail.repository.js';
import { TenderDetailService } from './tender-detail.service.js';
import { TenderFacetsRepository } from './tender-facets.repository.js';
import { TenderInsightsService } from './tender-insights.service.js';
import { TenderListService } from './tender-list.service.js';
import { TenderStatsRepository } from './tender-stats.repository.js';
import { TendersController } from './tenders.controller.js';

@Module({
  imports: [CatalogModule, ProjectsModule, AwardsModule],
  controllers: [TendersController],
  providers: [
    TenderListService,
    TenderFacetsRepository,
    TenderStatsRepository,
    TenderInsightsService,
    TenderDetailRepository,
    TenderDetailService,
    TenderAuthoritiesRepository,
    TenderAuthoritiesService,
  ],
})
export class TendersModule {}
