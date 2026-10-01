import { Inject, Injectable } from '@nestjs/common';
import type { Redis } from 'ioredis';

import type { AiibFeedState } from '@pintell/sources/aiib';
import { REDIS_CACHE } from '../../infra/tokens.js';

const KEY = 'pintell:source:aiib:listing:v2';
const EMPTY: AiibFeedState = { etag: undefined, lastModified: undefined, rows: 0 };

/** ETag state is saved only after every batch is written, so a killed sync repeats safely. */
export abstract class AiibFeedStateStore {
  abstract read(): Promise<AiibFeedState>;
  abstract write(state: AiibFeedState): Promise<void>;
}

@Injectable()
export class RedisAiibFeedStateStore extends AiibFeedStateStore {
  constructor(@Inject(REDIS_CACHE) private readonly redis: Redis) {
    super();
  }

  async read(): Promise<AiibFeedState> {
    const value = await this.redis.get(KEY);
    if (value === null) return EMPTY;
    const [etag = '', lastModified = '', rows = ''] = value.split('\n', 3);
    const count = /^\d+$/u.test(rows) ? Number(rows) : Number.NaN;
    if ((etag === '' && lastModified === '') || !Number.isSafeInteger(count)) return EMPTY;
    return {
      etag: etag === '' ? undefined : etag,
      lastModified: lastModified === '' ? undefined : lastModified,
      rows: count,
    };
  }

  async write(state: AiibFeedState): Promise<void> {
    if ((state.etag === undefined && state.lastModified === undefined) || state.rows < 0) {
      await this.redis.del(KEY);
      return;
    }
    await this.redis.set(KEY, `${state.etag ?? ''}\n${state.lastModified ?? ''}\n${state.rows}`);
  }
}
