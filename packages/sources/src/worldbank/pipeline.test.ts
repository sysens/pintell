import { readFileSync } from 'node:fs';

import { jsonObjectSchema } from '@pintell/contracts';
import { MockAgent } from 'undici';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';

import { createRunStats } from '../sync/run-stats.js';
import { resolveWorldBankProjectsConfig } from './config.js';
import { mapPipelineProject, readWorldBankPipeline } from './pipeline.js';
import { WorldBankProjectsClient } from './projects-client.js';

/** Three focus-country pipeline projects of 2026-09-25, team leads scrubbed. */
const BODY = readFileSync(new URL('./__fixtures__/pipeline-v3.json', import.meta.url), 'utf8');
const RECORDS = Object.values(
  z.object({ projects: z.record(z.string(), jsonObjectSchema) }).parse(JSON.parse(BODY)).projects,
);

describe('mapPipelineProject', () => {
  it('stores a pipeline project as a potential opportunity with its own sectors', () => {
    const [energy] = RECORDS.filter((record) => record.id === 'P513848');
    const notice = energy === undefined ? null : mapPipelineProject(energy);
    expect(notice?.contact.organization).toContain('Heat Supply JSC');
    expect(notice?.opportunity.sectors).toContain('energy');
    expect(notice).toMatchObject({
      id: 'WB-PIPELINE-P513848',
      noticeType: 'Pipeline Project',
      country: 'Uzbekistan',
      projectId: 'P513848',
      deadlineDate: null,
      contact: { name: 'Team Lead' },
      sourceUrl: 'https://projects.worldbank.org/en/projects-operations/project-detail/P513848',
      opportunity: { kind: 'potential' },
    });
  });

  it('refuses a record without a project id', () => {
    expect(mapPipelineProject({ project_name: 'Nameless' })).toBeNull();
  });
});

describe('readWorldBankPipeline', () => {
  let agent: MockAgent;

  beforeEach(() => {
    agent = new MockAgent();
    agent.disableNetConnect();
  });

  afterEach(async () => {
    await agent.close();
  });

  it('reads the focus pipeline and leaves out a project that already has notices', async () => {
    let asked = '';
    agent
      .get('https://search.worldbank.org')
      .intercept({
        path: (path) => {
          asked = path;
          return path.startsWith('/api/v3/projects');
        },
      })
      .reply(200, BODY);
    const client = new WorldBankProjectsClient(
      resolveWorldBankProjectsConfig({ userAgent: 'PintellTest/1.0' }),
      { dispatcher: agent, sleep: () => Promise.resolve() },
    );
    const stats = createRunStats('worldbank');

    const read = await readWorldBankPipeline({
      client,
      countries: ['Uzbekistan', 'Kyrgyz Republic'],
      withNotices: () => Promise.resolve(new Set(['P519120'])),
      stats,
    });

    expect(new URL(asked, 'https://x').searchParams.get('countryshortname_exact')).toBe(
      'Uzbekistan^Kyrgyz Republic',
    );
    expect(read.listedIds.sort()).toEqual(['WB-PIPELINE-P512525', 'WB-PIPELINE-P513848']);
    expect(stats).toMatchObject({ noticesSeen: 3, skipped: 1 });
  });
});
