import type { Provider } from '@nestjs/common';
import type { DatabaseHandle } from '@pintell/db';
import { AnswerCache, RecordSources, Retriever, VectorCapabilityProbe } from '@pintell/search';

import { DATABASE } from '../../infrastructure/database/database.module.js';
import { ModelRuntime } from '../models/model-runtime.js';

/**
 * The read side of `@pintell/search`, built once over the API's pool. One
 * capability probe serves the retriever and the answer cache, so the
 * pgvector version is read once per process.
 */
export const RETRIEVAL_PROVIDERS: Provider[] = [
  {
    provide: VectorCapabilityProbe,
    inject: [DATABASE],
    useFactory: (database: DatabaseHandle) => new VectorCapabilityProbe(database.db),
  },
  {
    provide: Retriever,
    inject: [DATABASE, VectorCapabilityProbe],
    useFactory: (database: DatabaseHandle, capabilities: VectorCapabilityProbe) =>
      new Retriever(database.db, { capabilities }),
  },
  {
    provide: AnswerCache,
    inject: [DATABASE, VectorCapabilityProbe],
    useFactory: (database: DatabaseHandle, capabilities: VectorCapabilityProbe) =>
      new AnswerCache(database.db, { capabilities }),
  },
  {
    provide: RecordSources,
    inject: [DATABASE, ModelRuntime],
    useFactory: (database: DatabaseHandle, runtime: ModelRuntime) =>
      new RecordSources(database.db, {
        countryGroup: runtime.config.chatCountryGroup,
        searchPath: '/search',
      }),
  },
];
