import { Module } from '@nestjs/common';

import { NoticeCatalogRepository } from './notice-catalog.repository.js';

/**
 * Shared read model of the product modules (tenders, awards, companies,
 * projects, team leads, documents, source viewer): list rows and notice
 * lookups. No routes of its own, so it is imported by those modules rather
 * than listed in FEATURE_MODULES.
 */
@Module({
  providers: [NoticeCatalogRepository],
  exports: [NoticeCatalogRepository],
})
export class CatalogModule {}
