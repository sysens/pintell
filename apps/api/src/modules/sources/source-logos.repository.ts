import { Injectable } from '@nestjs/common';
import type { SyncedSource } from '@pintell/contracts';
import type { DatabaseHandle } from '@pintell/db';
import { sourceLogos } from '@pintell/db/schema';
import { eq } from 'drizzle-orm';

import { InjectDatabase } from '../../infrastructure/database/database.module.js';

/** Where a bank's stored logo lives, as the weekly refresh recorded it. */
export interface StoredLogoRecord {
  readonly storageKey: string;
  readonly contentType: string;
}

@Injectable()
export class SourceLogosRepository {
  constructor(@InjectDatabase() private readonly database: DatabaseHandle) {}

  async find(source: SyncedSource): Promise<StoredLogoRecord | null> {
    const [row] = await this.database.db
      .select({ storageKey: sourceLogos.storageKey, contentType: sourceLogos.contentType })
      .from(sourceLogos)
      .where(eq(sourceLogos.source, source))
      .limit(1);
    return row ?? null;
  }
}
