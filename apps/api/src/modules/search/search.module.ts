import { Module } from '@nestjs/common';
import { AnswerCache, RecordSources, Retriever } from '@pintell/search';

import { ModelsModule } from '../models/models.module.js';
import { RETRIEVAL_PROVIDERS } from './retrieval.providers.js';
import { SearchController } from './search.controller.js';
import { SearchService } from './search.service.js';
import { SearchSourceRepository } from './search-source.repository.js';

/** Hybrid search and passage sources (L-35); exports the retrieval stack to the chat. */
@Module({
  imports: [ModelsModule],
  controllers: [SearchController],
  providers: [...RETRIEVAL_PROVIDERS, SearchSourceRepository, SearchService],
  exports: [Retriever, AnswerCache, RecordSources, ModelsModule],
})
export class SearchModule {}
