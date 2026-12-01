import { describe, expect, it } from 'vitest';

import {
  OPPORTUNITY_BLOCKS,
  blockAccess,
  blockOutline,
  type OpportunityBlockId,
} from './opportunity-blocks';

describe('blockAccess', () => {
  it('opens every block to a member', () => {
    for (const block of OPPORTUNITY_BLOCKS) {
      expect(blockAccess(block, 'member')).toBe('open');
    }
  });

  it('shows a visitor the key facts and the tools, a teaser of the scope, and nothing else', () => {
    const access = Object.fromEntries(
      OPPORTUNITY_BLOCKS.map((block) => [block, blockAccess(block, 'visitor')]),
    );
    expect(access).toEqual({
      'key-facts': 'open',
      submission: 'hidden',
      scope: 'teaser',
      'compliance-notice': 'hidden',
      'compliance-tor': 'hidden',
      evaluation: 'hidden',
      'key-experts': 'hidden',
      'cost-estimate': 'hidden',
      award: 'hidden',
      radar: 'hidden',
      documents: 'hidden',
      contacts: 'hidden',
      project: 'hidden',
      workspace: 'open',
      'original-notice': 'hidden',
    });
  });
});

describe('blockOutline', () => {
  const present = new Set<OpportunityBlockId>([
    'key-facts',
    'original-notice',
    'evaluation',
    'submission',
    'workspace',
  ]);

  it('lists the present blocks in page order, without the key facts in the header', () => {
    expect(blockOutline(present, 'member')).toEqual([
      'submission',
      'evaluation',
      'workspace',
      'original-notice',
    ]);
  });

  it('leaves out what the viewer may not see', () => {
    expect(blockOutline(new Set([...present, 'scope']), 'visitor')).toEqual(['scope', 'workspace']);
  });
});
