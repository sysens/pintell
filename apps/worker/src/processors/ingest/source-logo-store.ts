import type { NoticeSource } from '@pintell/contracts';
import type { Database } from '@pintell/db';
import { sourceLogos } from '@pintell/db/schema';
import { Inject, Injectable } from '@nestjs/common';
import { eq } from 'drizzle-orm';

import { DATABASE } from '../../infra/tokens.js';

/** A bank's logo as `source_logos` keeps it. */
export interface StoredLogo {
  readonly source: NoticeSource;
  readonly storageKey: string;
  readonly contentType: string;
  readonly byteSize: number;
  readonly sha256: string;
  readonly originUrl: string;
  readonly located: 'page' | 'fallback';
  /** Why the bank's page did not give the logo, when the fallback did. */
  readonly problem: string | null;
}

export abstract class SourceLogoStore {
  /** Records a logo stored at `at`, replacing the bank's previous one. */
  abstract save(logo: StoredLogo, at: Date): Promise<void>;
  /** Records a refresh that stored nothing; the last good logo stays. */
  abstract recordFailure(source: NoticeSource, error: string, at: Date): Promise<void>;
}

@Injectable()
export class DrizzleSourceLogoStore extends SourceLogoStore {
  constructor(@Inject(DATABASE) private readonly db: Database) {
    super();
  }

  async save(logo: StoredLogo, at: Date): Promise<void> {
    const row = {
      storageKey: logo.storageKey,
      contentType: logo.contentType,
      byteSize: logo.byteSize,
      sha256: logo.sha256,
      originUrl: logo.originUrl,
      located: logo.located,
      fetchedAt: at,
      checkedAt: at,
      lastError: logo.problem,
    };
    await this.db
      .insert(sourceLogos)
      .values({ source: logo.source, ...row })
      .onConflictDoUpdate({ target: sourceLogos.source, set: row });
  }

  async recordFailure(source: NoticeSource, error: string, at: Date): Promise<void> {
    await this.db
      .update(sourceLogos)
      .set({ checkedAt: at, lastError: error })
      .where(eq(sourceLogos.source, source));
  }
}
