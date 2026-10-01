import { Test } from '@nestjs/testing';
import {
  type ConsultingAudience,
  recommendationsResponseSchema,
  type RecommendationsQuery,
} from '@pintell/contracts';
import { getLoggerToken } from 'nestjs-pino';
import { beforeEach, describe, expect, it } from 'vitest';

import { silentLog } from '../../common/logging/log-sink.js';
import { CacheService } from '../../infrastructure/cache/cache.service.js';
import { JobsService } from '../../infrastructure/queue/jobs.service.js';
import { listRow } from '../catalog/testing/fixtures.js';
import { ComplianceContextService } from '../compliance/compliance-context.service.js';
import {
  contextService,
  FakeRequirements,
  FakeVendors,
  FixedFx,
  requirement,
  vendor,
} from '../compliance/testing/compliance-fakes.js';
import { FxRatesService } from '../compliance/fx-rates.service.js';
import { VendorRepository } from '../compliance/vendor.repository.js';
import { PassthroughCache, STUB_DATABASE } from '../member/testing/stubs.js';
import {
  type CandidateRow,
  type NoticeRequirement,
  RecommendationsRepository,
  type ScoredRow,
} from './recommendations.repository.js';
import {
  ENOUGH_STORED_SCORES,
  ON_THE_FLY_CANDIDATES,
  RecommendationsService,
} from './recommendations.service.js';

const NOW = new Date('2026-09-24T08:00:00.000Z');
const USD = { amount: 1_000_000, currency: 'USD' } as const;

type PageOptions = Parameters<RecommendationsRepository['scored']>[2];
type CandidateProfile = Parameters<RecommendationsRepository['candidates']>[2];

/** `match_scores` as the SQL reads it: min score, best first, soonest deadline, id. */
class FakeRecommendations extends RecommendationsRepository {
  stored: ScoredRow[] = [];
  candidateRows: CandidateRow[] = [];
  requirementRows: NoticeRequirement[] = [];
  readonly pages: PageOptions[] = [];
  readonly candidateLimits: number[] = [];
  readonly candidateAudiences: (ConsultingAudience | undefined)[] = [];

  constructor() {
    super(STUB_DATABASE);
  }

  override scored(_organizationId: string, _now: Date, options: PageOptions) {
    this.pages.push(options);
    const kept = this.stored
      .filter((row) => row.matchScore >= options.minScore)
      .toSorted(
        (left, right) =>
          right.matchScore - left.matchScore ||
          (left.deadlineAt?.getTime() ?? 0) - (right.deadlineAt?.getTime() ?? 0) ||
          left.id.localeCompare(right.id),
      );
    return Promise.resolve({
      rows: kept.slice(options.offset, options.offset + options.limit),
      total: kept.length,
    });
  }

  override candidates(
    _organizationId: string,
    _now: Date,
    _profile: CandidateProfile,
    limit: number,
    audience?: ConsultingAudience,
  ): Promise<CandidateRow[]> {
    this.candidateLimits.push(limit);
    this.candidateAudiences.push(audience);
    return Promise.resolve(this.candidateRows.slice(0, limit));
  }

  override requirements(noticeIds: readonly string[]): Promise<NoticeRequirement[]> {
    return Promise.resolve(this.requirementRows.filter((row) => noticeIds.includes(row.noticeId)));
  }
}

function scored(id: string, matchScore: number, deadlineDay: number): ScoredRow {
  return {
    ...listRow({
      id,
      deadlineAt: new Date(`2026-10-${String(deadlineDay).padStart(2, '0')}T12:00:00Z`),
    }),
    matchScore,
    hardEligibilityPass: matchScore >= 50 ? true : null,
  };
}

function candidate(id: string, overrides: Partial<CandidateRow> = {}): CandidateRow {
  return {
    ...listRow({ id }),
    estimatedValue: null,
    currency: null,
    budgetType: null,
    ...overrides,
  };
}

const query = (overrides: Partial<RecommendationsQuery> = {}): RecommendationsQuery => ({
  page: 1,
  pageSize: 20,
  ...overrides,
});

describe('RecommendationsService', () => {
  let repository: FakeRecommendations;
  let vendors: FakeVendors;
  let queued: string[];
  let queueDown: boolean;
  let service: RecommendationsService;

  beforeEach(async () => {
    repository = new FakeRecommendations();
    vendors = new FakeVendors();
    vendors.stored = vendor({ scalars: { annual_turnover_avg: USD }, collections: {} });
    queued = [];
    queueDown = false;
    const moduleRef = await Test.createTestingModule({
      providers: [
        RecommendationsService,
        { provide: RecommendationsRepository, useValue: repository },
        {
          provide: ComplianceContextService,
          useValue: contextService(new FakeRequirements(), vendors),
        },
        { provide: VendorRepository, useValue: vendors },
        { provide: FxRatesService, useValue: new FixedFx() },
        { provide: CacheService, useValue: new PassthroughCache() },
        {
          provide: JobsService,
          useValue: {
            enqueue: (_queue: string, _name: string, input: object) => {
              if (queueDown) {
                return Promise.reject(new Error('redis is down'));
              }
              queued.push(JSON.stringify(input));
              return Promise.resolve({ id: 'job', queue: 'maintenance', deduplicated: false });
            },
          },
        },
        { provide: getLoggerToken(RecommendationsService.name), useValue: silentLog },
      ],
    }).compile();
    service = moduleRef.get(RecommendationsService);
  });

  describe('with a warm score cache', () => {
    beforeEach(() => {
      repository.stored = Array.from({ length: ENOUGH_STORED_SCORES + 5 }, (_, index) =>
        scored(`OP${String(100 + index)}`, 90 - index, 1 + (index % 20)),
      );
    });

    it('reads the ranking straight from the cache, exactly counted, and queues nothing', async () => {
      const page = await service.compute('org_1', query({ page: 2, pageSize: 10 }), NOW);
      expect(recommendationsResponseSchema.parse(page)).toEqual(page);
      expect(repository.pages).toEqual([{ minScore: 0, limit: 10, offset: 10 }]);
      expect(page.items.map((item) => item.matchScore)).toEqual([
        80, 79, 78, 77, 76, 75, 74, 73, 72, 71,
      ]);
      expect(page).toMatchObject({ total: ENOUGH_STORED_SCORES + 5, totalIsEstimate: false });
      expect(repository.candidateLimits).toEqual([]);
      expect(queued).toEqual([]);
    });

    it('applies the minimum score to the cached rows', async () => {
      const page = await service.compute('org_1', query({ minScore: 85 }), NOW);
      expect(page.items.map((item) => item.matchScore)).toEqual([90, 89, 88, 87, 86, 85]);
    });
  });

  describe('with a cold score cache', () => {
    it('queues a full recompute and scores a bounded candidate set in the request', async () => {
      repository.stored = [scored('OP_CACHED', 40, 3)];
      repository.candidateRows = [
        candidate('OP_FAR', { category: 'construction', countries: ['Chile'], country: 'Chile' }),
        candidate('OP_NEAR'),
      ];
      const page = await service.compute('org_1', query(), NOW);
      expect(queued).toEqual([JSON.stringify({ organizationId: 'org_1' })]);
      expect(repository.candidateLimits).toEqual([ON_THE_FLY_CANDIDATES]);
      expect(page.totalIsEstimate).toBe(true);
      expect(page.total).toBe(3);
      const ids = page.items.map((item) => item.id);
      expect(new Set(ids)).toEqual(new Set(['OP_CACHED', 'OP_FAR', 'OP_NEAR']));
      // The vendor works in consulting in Uzbekistan: that tender outranks the Chilean construction.
      expect(ids.indexOf('OP_NEAR')).toBeLessThan(ids.indexOf('OP_FAR'));
      const scores = page.items.map((item) => item.matchScore);
      expect(scores).toEqual(scores.toSorted((left, right) => right - left));
    });

    it('lets a failed mandatory requirement pull a candidate down and says so', async () => {
      repository.candidateRows = [candidate('OP_BLOCKED'), candidate('OP_CLEAR')];
      repository.requirementRows = [
        {
          ...requirement({
            expression: {
              kind: 'scalar',
              key: 'annual_turnover_avg',
              op: '>=',
              value: { amount: 5_000_000, currency: 'USD' },
            },
          }),
          noticeId: 'OP_BLOCKED',
        },
      ];
      const page = await service.compute('org_1', query(), NOW);
      const blocked = page.items.find((item) => item.id === 'OP_BLOCKED');
      const clear = page.items.find((item) => item.id === 'OP_CLEAR');
      expect(blocked?.hardEligibilityPass).toBe(false);
      expect(blocked?.matchScore).toBeLessThan(clear?.matchScore ?? 0);
    });

    it('hides on-the-fly scores below the minimum and pages the merged ranking', async () => {
      repository.candidateRows = [
        candidate('OP_A'),
        candidate('OP_B', { category: 'construction', countries: ['Chile'], country: 'Chile' }),
      ];
      const all = await service.compute('org_1', query(), NOW);
      const threshold = Math.max(...all.items.map((item) => item.matchScore));
      const strict = await service.compute('org_1', query({ minScore: threshold }), NOW);
      expect(strict.items.every((item) => item.matchScore >= threshold)).toBe(true);
      expect(strict.items.length).toBeLessThan(all.items.length);
      const second = await service.compute('org_1', query({ page: 2, pageSize: 1 }), NOW);
      expect(second.items.map((item) => item.id)).toEqual([all.items[1]?.id]);
    });

    it('keeps an expert’s list to assignments for individual consultants', async () => {
      await service.compute('org_1', query({ audience: 'individual' }), NOW);
      expect(repository.pages.map((options) => options.audience)).toEqual([
        'individual',
        'individual',
      ]);
      expect(repository.candidateAudiences).toEqual(['individual']);
    });

    it('still answers when the queue is down', async () => {
      queueDown = true;
      repository.candidateRows = [candidate('OP_A')];
      const page = await service.compute('org_1', query(), NOW);
      expect(page.items.map((item) => item.id)).toEqual(['OP_A']);
    });

    it('answers an empty page when nothing is open and nothing is cached', async () => {
      const page = await service.compute('org_1', query(), NOW);
      expect(page).toMatchObject({ items: [], total: 0, totalIsEstimate: true });
    });
  });

  it('refuses an organization without a profile row', async () => {
    vendors.stored = null;
    await expect(service.compute('org_1', query(), NOW)).rejects.toMatchObject({ status: 403 });
  });
});
