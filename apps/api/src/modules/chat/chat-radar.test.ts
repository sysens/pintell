import type { RadarResult } from '@pintell/contracts';
import { beforeEach, describe, expect, it } from 'vitest';

import { message, ScriptedClaude } from '../models/testing/claude-fakes.js';
import { collect } from './testing/chat-fakes.js';
import { type ChatHarness, chatHarness } from './testing/chat-harness.js';

const AWARD_URL =
  'https://projects.worldbank.org/en/projects-operations/procurement-detail/OP00412999';

const singleBid: RadarResult = {
  code: 'single_bid',
  scope: 'award',
  basis: 'rule',
  outcome: 'signal',
  severity: 'high',
  reason: null,
  checked: {},
  findings: [
    {
      kind: 'single_bid',
      severity: 'high',
      confidence: 'verified',
      facts: { winner: 'Royal Dizayn', usd: 1_200_000 },
      evidence: [
        {
          kind: 'award_text',
          quote: 'Bidder Name: Royal Dizayn',
          highlights: ['Royal Dizayn'],
          noticeId: 'OP00412999',
          url: AWARD_URL,
          locator: null,
          page: null,
        },
      ],
    },
  ],
};

/** The first sentence cites the passage, the second the radar record after it. */
const RADAR_ANSWER = JSON.stringify({
  claims: [
    { text: 'The bid security is USD 10,000.', sources: [0] },
    { text: 'The last award drew a single bid; ask the buyer why.', sources: [1] },
  ],
});

/** What the model was given to read: the user turn of its one request. */
function prompt(claude: ScriptedClaude): string {
  return JSON.stringify(claude.requests[0]?.messages ?? []);
}

describe('the tender chat reads the risk radar', () => {
  let h: ChatHarness;

  beforeEach(() => {
    h = chatHarness();
  });

  async function ask(claude: ScriptedClaude) {
    const events = await collect(
      h.orchestrator(claude).run(h.turn(claude), new AbortController().signal),
    );
    const answer = events.at(-1);
    if (answer?.event !== 'answer') {
      throw new Error('expected a stored answer');
    }
    return answer.data.message;
  }

  it('hands the model the signals with their evidence and link, and keeps a claim citing them', async () => {
    h.radar.response = {
      state: 'ready',
      computedAt: '2026-12-01T05:17:00.000Z',
      rulesVersion: 2,
      projectId: 'P162263',
      results: [singleBid],
      sources: {
        noticesCompared: 3,
        awardsCompared: 2,
        sanctionsFetchedAt: null,
        isrDate: null,
        isrSequence: null,
        panelFetchedAt: null,
      },
    };
    const claude = new ScriptedClaude([message(RADAR_ANSWER)]);
    const answer = await ask(claude);
    expect(h.radar.asked).toEqual(['OP00001']);
    expect(prompt(claude)).toContain('[high] single_bid');
    expect(prompt(claude)).toContain(AWARD_URL);
    expect(prompt(claude)).toContain('No other check raised a signal.');
    expect(answer.sources[1]).toMatchObject({
      type: 'record',
      title: 'Risk radar of this tender (Pintell’s own checks)',
      citation: { kind: 'record', noticeId: 'OP00001', section: 'radar' },
    });
    expect(answer.claims.map((claim) => claim.sourceIndexes)).toEqual([[0], [1]]);
  });

  it('tells the model a pending radar has not checked the tender', async () => {
    h.radar.response = { state: 'pending' };
    const claude = new ScriptedClaude([message(RADAR_ANSWER)]);
    await ask(claude);
    expect(prompt(claude)).toContain('has not checked OP00001 under its current rules yet');
    expect(prompt(claude)).toContain('not a clean result');
  });

  it('answers without the radar when it cannot be read, and never asks for an unscoped one', async () => {
    h.radar.failing = true;
    const claude = new ScriptedClaude([message(RADAR_ANSWER)]);
    const answer = await ask(claude);
    expect(answer.sources).toHaveLength(1);
    expect(answer.claims).toHaveLength(1);
    expect(answer.unsupportedClaims).toBe(1);

    const unscoped = chatHarness();
    const other = new ScriptedClaude([message(RADAR_ANSWER)]);
    await collect(
      unscoped.orchestrator(other).run(
        unscoped.turn(other, {
          noticeId: null,
          body: { question: 'Open tenders?', locale: 'en' },
        }),
        new AbortController().signal,
      ),
    );
    expect(unscoped.radar.asked).toEqual([]);
  });
});
