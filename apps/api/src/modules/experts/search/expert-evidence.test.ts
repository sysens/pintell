import {
  EXPERT_EVIDENCE_DAILY_LIMIT,
  type ExpertMatch,
  type ExpertSearchDetail,
  parseEvidenceRun,
  type StoredExpertEvidence,
} from '@pintell/contracts';
import { evidenceRequirements, evidenceRequirementsKey } from '@pintell/domain/matching';
import { describe, expect, it } from 'vitest';

import { AppError } from '../../../common/errors/app-error.js';
import { ExpertEvidenceService } from './expert-evidence.service.js';
import { unchecked, withEvidence } from './expert-evidence-view.js';
import { matchPosition, shownPositions } from './expert-search-view.js';
import { principal } from './testing/search-service-fakes.js';
import { card, ORG, part, SEARCH_ID } from './testing/search-fakes.js';

function firstPosition() {
  const [shown] = shownPositions([
    part({
      title: 'Team Leader',
      generalExperienceYears: 15,
      education: 'MSc in Civil Engineering',
    }),
  ]).positions;
  if (shown === undefined) {
    throw new Error('fixture');
  }
  return shown;
}
const position = firstPosition();
const KEY = evidenceRequirementsKey(evidenceRequirements(position));

const match = (fullName: string): ExpertMatch => ({
  expert: card({ fullName }),
  score: 100,
  coverage: 0.5,
  factors: [],
  evidence: null,
});

const stored = (
  outcomes: Partial<Record<'role' | 'experience' | 'education', 'met' | 'unmet' | 'unknown'>>,
  requirementsKey = KEY,
): StoredExpertEvidence => ({
  requirementsKey,
  items: Object.entries(outcomes).map(([requirement, outcome]) => ({
    requirement: requirement as 'role',
    outcome,
    quote: outcome === 'met' ? 'Team Leader' : null,
    reason: 'because',
  })),
  model: 'claude-sonnet-5-5',
  promptVersion: 'expert-evidence-v1',
  checkedAt: '2026-11-27T09:00:00.000Z',
});

describe('withEvidence', () => {
  const [first, second, third, fourth] = ['Ann', 'Bob', 'Cy', 'Dee'].map(match);
  if (first === undefined || second === undefined || third === undefined || fourth === undefined) {
    throw new Error('fixture');
  }
  const matches = [first, second, third, fourth];

  it('puts the checked candidates first, by what the check found, and leaves the rest in order', () => {
    const answered = withEvidence(position, matches, {
      run: { state: 'idle', failureCode: null },
      evidence: new Map([
        // Shown to lack the years: below the one nothing is held against.
        [second.expert.id, stored({ role: 'met', experience: 'unmet', education: 'met' })],
        [third.expert.id, stored({ role: 'met', experience: 'met', education: 'met' })],
        // Checked for another wording of the requirements: not this position's.
        [fourth.expert.id, stored({ role: 'met' }, 'v1-00000000')],
      ]),
    });
    expect(answered.matches.map((entry) => entry.expert.fullName)).toEqual([
      'Cy',
      'Bob',
      'Ann',
      'Dee',
    ]);
    expect(answered.matches[0]?.evidence).toMatchObject({ score: 100, model: 'claude-sonnet-5-5' });
    expect(answered.matches[1]?.evidence?.score).toBe(59);
    expect(answered.matches[3]?.evidence).toBeNull();
    expect(unchecked(answered.matches)).toEqual([first.expert.id, fourth.expert.id]);
  });

  it('says where a check stands, and nothing of one never asked for', () => {
    expect(withEvidence(position, matches, undefined)).toEqual({
      matches,
      evidenceCheck: { state: 'idle', failureCode: null },
    });
    expect(parseEvidenceRun('running')).toEqual({ state: 'running', failureCode: null });
    expect(parseEvidenceRun('failed:quota_exhausted')).toEqual({
      state: 'failed',
      failureCode: 'quota_exhausted',
    });
    expect(parseEvidenceRun('failed:nonsense').state).toBe('idle');
    expect(parseEvidenceRun(null).state).toBe('idle');
  });
});

describe('POST /v1/organization/expert-searches/:id/positions/:positionId/evidence', () => {
  const now = new Date('2026-11-27T09:00:00.000Z');

  function setUp(options: { checkedToday?: number; running?: boolean; model?: boolean } = {}) {
    const leader = card({ fullName: 'Zoe Leader', briefInfo: 'Team Leader' });
    const other = card({ fullName: 'Adam Other', briefInfo: 'Team Leader, bridges' });
    const shown = matchPosition(
      position,
      {
        seat: { id: 'c1', slug: 'team-leader-project-manager', name: { en: 'TL', uz: '', ru: '' } },
        total: 2,
        cards: [leader, other],
      },
      {
        checks: {
          run: { state: options.running === true ? 'running' : 'idle', failureCode: null },
          evidence: new Map([[leader.id, stored({ role: 'met' })]]),
        },
      },
    );
    const detail = { positions: [shown] } as ExpertSearchDetail;
    const queued: { name: string; input: object }[] = [];
    const marked: string[] = [];
    const countedSince: Date[] = [];
    const service = new ExpertEvidenceService(
      { detail: () => Promise.resolve(detail) },
      {
        markRunning: (_search, positionId) => Promise.resolve(void marked.push(positionId)),
        checkedSince: (_organization, since) => {
          countedSince.push(since);
          return Promise.resolve(options.checkedToday ?? 0);
        },
      },
      {
        enqueue: (_queue: string, name: string, input: object) => {
          queued.push({ name, input });
          return Promise.resolve({ jobId: 'job_1', deduplicated: false });
        },
      } as never,
      {
        requireClaude: () => {
          if (options.model === false) {
            throw new AppError('feature_disabled', 503, 'No model.');
          }
          return {} as never;
        },
      },
    );
    return { service, queued, marked, other, countedSince };
  }

  it('queues a check of the candidates no check has read, worded as the position shows', async () => {
    const { service, queued, marked, other, countedSince } = setUp({ checkedToday: 10 });
    expect(await service.request(principal, SEARCH_ID, 'p1', 'uz', now)).toEqual({
      status: 'queued',
      candidates: 1,
      remainingToday: EXPERT_EVIDENCE_DAILY_LIMIT - 10,
    });
    // The allowance is a UTC day's: what was checked since its midnight counts.
    expect(countedSince).toEqual([new Date('2026-11-27T00:00:00.000Z')]);
    expect(marked).toEqual(['p1']);
    expect(queued).toEqual([
      {
        name: 'check-expert-evidence',
        input: {
          searchId: SEARCH_ID,
          organizationId: ORG,
          positionId: 'p1',
          title: 'Team Leader',
          requirements: evidenceRequirements(position),
          requirementsKey: KEY,
          expertIds: [other.id],
          locale: 'uz',
        },
      },
    ]);
  });

  it('queues nothing when the allowance is spent, or a check is under way', async () => {
    const spent = setUp({ checkedToday: EXPERT_EVIDENCE_DAILY_LIMIT });
    expect(await spent.service.request(principal, SEARCH_ID, 'p1', 'en', now)).toEqual({
      status: 'limit_reached',
      candidates: 1,
      remainingToday: 0,
    });
    const running = setUp({ running: true });
    expect(await running.service.request(principal, SEARCH_ID, 'p1', 'en', now)).toMatchObject({
      status: 'nothing_to_check',
    });
    expect([...spent.queued, ...running.queued]).toEqual([]);
  });

  it('answers 404 for a position the search does not show, and 503 without a model', async () => {
    const { service, queued } = setUp();
    await expect(service.request(principal, SEARCH_ID, 'p9', 'en', now)).rejects.toMatchObject({
      status: 404,
    });
    await expect(
      setUp({ model: false }).service.request(principal, SEARCH_ID, 'p1', 'en', now),
    ).rejects.toMatchObject({ status: 503 });
    expect(queued).toEqual([]);
  });
});
