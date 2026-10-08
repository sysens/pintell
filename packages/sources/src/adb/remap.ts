import type { JsonObject } from '@pintell/contracts';
import { z } from 'zod';

import { PLAIN_COUNTRY_CONTEXT } from '../shared/text.js';
import type { SourceNotice } from '../types.js';
import { DEFAULT_ADB_CONFIG } from './config.js';
import { csrnRecordSchema } from './csrn-reader.js';
import type { CsrnRow } from './listing-parser.js';
import { mapCsrn } from './mapper.js';

/** What `mapCsrn` stores as a notice's raw payload. */
const storedCsrnSchema = z.object({
  listing: z.record(z.string(), z.string()),
  detail: csrnRecordSchema,
  sectors: z.array(z.string()),
});

/**
 * A stored CSRN mapped again from its own raw payload, after a change to how
 * a CSRN maps. The listing row is rebuilt from the values kept in the payload
 * (no session tokens: nothing is fetched); placement is not re-decided, so the
 * caller keeps the stored countries. Null for a payload that is not a CSRN's.
 */
export function remapStoredCsrn(raw: JsonObject): SourceNotice | null {
  const stored = storedCsrnSchema.safeParse(raw);
  if (!stored.success) {
    return null;
  }
  const { listing, detail, sectors } = stored.data;
  const value = (key: string): string => listing[key] ?? '';
  const row: CsrnRow = {
    csrnId: value('csrn_id'),
    title: value('title'),
    projectUrl: value('project_url'),
    projectId: value('project_id'),
    expertise: value('expertise'),
    consultantType: value('consultant_type'),
    engagementMonths: value('engagement_months'),
    published: value('published'),
    deadline: value('deadline'),
    tokens: { csrnId: value('csrn_id'), rowIndex: '', rowId: '' },
  };
  return mapCsrn(row, detail, {
    countries: PLAIN_COUNTRY_CONTEXT,
    place: null,
    sectors,
    listingUrl: DEFAULT_ADB_CONFIG.listingUrl,
    portalUrl: DEFAULT_ADB_CONFIG.homeUrl,
    tendersUrl: DEFAULT_ADB_CONFIG.tendersUrl,
  });
}
