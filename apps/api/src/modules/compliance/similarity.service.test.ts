import { type RecordFilter, SIMILARITY_DAILY_LIMIT } from '@pintell/contracts';
import { similarityKey } from '@pintell/domain/compliance';
import { describe, expect, it } from 'vitest';

import { FakeJobs } from '../console/testing/console-fakes.js';
import { loadModelConfig } from '../models/model-config.js';
import { ModelRuntime } from '../models/model-runtime.js';
import { ScriptedClaude } from '../models/testing/claude-fakes.js';
import { SimilarityService } from './similarity.service.js';
import {
  contextService,
  FakeRequirements,
  FakeVendors,
  requirement,
  vendor,
} from './testing/compliance-fakes.js';

const NOW = new Date('2026-10-06T09:00:00Z');
const usd = (amount: number) => ({ amount, currency: 'USD' });

const piu = {
  title: 'PIU support, Samarkand water supply',
  services: ['piu_support'],
  consulting_value: usd(6_500_000),
  evidence_ids: ['d1'],
};

const where: RecordFilter[] = [
  { field: 'services', op: '==', value: 'project_management' },
  { field: 'consulting_value', op: '>=', value: usd(5_000_000) },
];

const pm = requirement({
  key: 'similar_contracts_count',
  criterionId: 'crit-pm',
  expression: {
    kind: 'exists',
    entity: 'contracts',
    where,
  },
});

function setup(
  judged = new Set<string>(),
  judgedToday = 0,
  claude: ScriptedClaude | null = new ScriptedClaude([]),
) {
  const requirements = new FakeRequirements();
  requirements.rows = [pm];
  const vendors = new FakeVendors();
  vendors.stored = vendor({ scalars: {}, collections: { contracts: [piu] } });
  const jobs = new FakeJobs();
  const judgements = {
    judged: () => Promise.resolve(judged),
    criteriaJudgedSince: () => Promise.resolve(judgedToday),
  };
  const service = new SimilarityService(
    contextService(requirements, vendors),
    judgements,
    jobs,
    new ModelRuntime(loadModelConfig({}), claude, null),
  );
  return { jobs, service };
}

describe('SimilarityService', () => {
  it('queues the check when a criterion is open only on similarity', async () => {
    const { jobs, service } = setup();
    await expect(service.request('org_1', 'OP00001', NOW)).resolves.toEqual({
      status: 'queued',
      criteria: 1,
      remainingToday: SIMILARITY_DAILY_LIMIT,
    });
    expect(jobs.named('judge-similarity')).toEqual([
      { organizationId: 'org_1', noticeId: 'OP00001' },
    ]);
  });

  it('spends nothing on a project already judged, or past the allowance', async () => {
    const judged = setup(new Set([`crit-pm|${similarityKey(where, piu)}`]));
    await expect(judged.service.request('org_1', 'OP00001', NOW)).resolves.toMatchObject({
      status: 'nothing_to_judge',
    });
    const tired = setup(new Set(), SIMILARITY_DAILY_LIMIT);
    await expect(tired.service.request('org_1', 'OP00001', NOW)).resolves.toMatchObject({
      status: 'limit_reached',
      remainingToday: 0,
    });
    expect([...judged.jobs.queued, ...tired.jobs.queued]).toEqual([]);
  });

  it('refuses on a deployment without a model rather than queue a check nobody runs', async () => {
    const { jobs, service } = setup(new Set(), 0, null);
    await expect(service.request('org_1', 'OP00001', NOW)).rejects.toMatchObject({
      status: 503,
      code: 'feature_disabled',
    });
    expect(jobs.queued).toEqual([]);
  });
});
