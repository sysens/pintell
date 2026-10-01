import { Module } from '@nestjs/common';
import type { DatabaseHandle } from '@pintell/db';
import { SimilarAwards } from '@pintell/search';

import { DATABASE } from '../../infrastructure/database/database.module.js';
import { CatalogModule } from '../catalog/catalog.module.js';
import { AwardsController, SimilarAwardsController } from './awards.controller.js';
import { AwardsRepository } from './awards.repository.js';
import { AwardsService } from './awards.service.js';

@Module({
  imports: [CatalogModule],
  controllers: [AwardsController, SimilarAwardsController],
  providers: [
    AwardsRepository,
    AwardsService,
    {
      // Reads the neighbours the worker precomputed; constructing it opens nothing.
      provide: SimilarAwards,
      inject: [DATABASE],
      useFactory: (database: DatabaseHandle): SimilarAwards => new SimilarAwards(database.db),
    },
  ],
  exports: [AwardsService, AwardsRepository],
})
export class AwardsModule {}
