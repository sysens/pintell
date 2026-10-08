import { Injectable } from '@nestjs/common';
import type { LocalizedText } from '@pintell/contracts';
import type { DatabaseHandle } from '@pintell/db';
import { requirementKeys } from '@pintell/db/schema';
import { inArray } from 'drizzle-orm';

import { InjectDatabase } from '../../infrastructure/database/database.module.js';
import type { KeyLabels } from './requirement-view.js';

/**
 * The vocabulary's names for requirement keys in the three languages, so a
 * criterion's sentence reads "Not debarred = yes" rather than
 * "not_debarred = yes". A key the vocabulary does not hold is left out and
 * shown as written.
 */
@Injectable()
export class KeyLabelsRepository {
  constructor(@InjectDatabase() private readonly database: DatabaseHandle) {}

  async labels(keys: readonly string[]): Promise<KeyLabels> {
    const unique = [...new Set(keys)];
    if (unique.length === 0) {
      return new Map();
    }
    const rows = await this.database.db
      .select({
        key: requirementKeys.key,
        en: requirementKeys.labelEn,
        uz: requirementKeys.labelUz,
        ru: requirementKeys.labelRu,
      })
      .from(requirementKeys)
      .where(inArray(requirementKeys.key, unique));
    return new Map(
      rows.map((row): [string, LocalizedText] => [row.key, { en: row.en, uz: row.uz, ru: row.ru }]),
    );
  }
}
