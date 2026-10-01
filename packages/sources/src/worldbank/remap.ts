import type { JsonObject } from '@pintell/contracts';

import type { SourceNotice } from '../types.js';
import { DEFAULT_WORLDBANK_CONFIG } from './config.js';
import { mapWorldBankNotice } from './notice-mapper.js';
import { mapPipelineProject } from './pipeline.js';

const PROJECT_ID = /^P\d{6}$/u;

/**
 * A stored World Bank notice mapped again from its own raw payload, after a
 * change to how a record maps: a procurement notice's procnotices record, or
 * a pipeline project's projects-API record (its id is the project's).
 */
export function remapStoredWorldBankNotice(raw: JsonObject): SourceNotice | null {
  if (typeof raw.id === 'string' && PROJECT_ID.test(raw.id)) {
    return mapPipelineProject(raw);
  }
  const mapped = mapWorldBankNotice(raw, {
    noticeDetailUrlTemplate: DEFAULT_WORLDBANK_CONFIG.noticeDetailUrlTemplate,
  });
  return mapped.ok ? mapped.notice : null;
}
