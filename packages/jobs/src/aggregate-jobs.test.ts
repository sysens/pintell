import { describe, expect, it } from 'vitest';

import { AGGREGATE_JOBS } from './aggregate-jobs.js';
import { RECURRING_SCHEDULES } from './schedules.js';
import { isJobName, jobNamesOf } from './types.js';

describe('AGGREGATE_JOBS', () => {
  it('names real jobs, and every ingest job but the logo refresh and the ECEPP files', () => {
    for (const name of AGGREGATE_JOBS) {
      expect(isJobName(name)).toBe(true);
    }
    expect(jobNamesOf('ingest').filter((name) => !AGGREGATE_JOBS.has(name))).toEqual([
      'capture-ebrd-files',
      'refresh-source-logos',
    ]);
  });

  it('keeps the work Pintell still owns out of the switch', () => {
    const owned = ['fetch-document', 'process-upload', 'classify', 'mirror-pull'] as const;
    for (const name of [...owned, 'capture-ebrd-files'] as const) {
      expect(AGGREGATE_JOBS.has(name)).toBe(false);
    }
  });

  it('schedules the mirror pull on its own queue and feature', () => {
    const pull = RECURRING_SCHEDULES.find((entry) => entry.id === 'mirror-pull');
    expect(pull).toMatchObject({ queue: 'mirror', feature: 'mirror', paid: false });
    expect(pull?.pattern).toBe(
      '1,3,5,7,9,11,13,15,17,19,21,23,25,27,29,31,33,35,37,39,41,43,45,47,49,51,53,55,57,59 * * * *',
    );
  });
});
