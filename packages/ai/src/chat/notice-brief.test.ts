import type { OpportunityDetails } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

import { noticeBrief, renderNoticeBrief } from './notice-brief.js';

const position = (title: string, minimumQualifications: string | null) => ({
  title,
  count: 1,
  personMonths: null,
  inputs: null,
  origin: null,
  isTeamLeader: false,
  placeOfAssignment: null,
  minimumQualifications,
});

const details = (
  overrides: Partial<Pick<OpportunityDetails, 'terms' | 'positions'>>,
): Pick<OpportunityDetails, 'terms' | 'positions'> => ({
  terms: null,
  positions: [],
  ...overrides,
});

describe('noticeBrief', () => {
  it('takes the expertise, objective and each position’s qualifications from the form', () => {
    const brief = noticeBrief(
      details({
        terms: {
          expertise: ['Power Systems Expert'],
          keywords: [],
          objective: 'Independent review of the feasibility study.',
          scope: null,
          outputs: null,
        },
        positions: [
          position('Power Systems Expert', 'An advanced degree in electrical engineering.'),
        ],
      }),
    );
    expect(brief).toEqual({
      expertise: ['Power Systems Expert'],
      objective: 'Independent review of the feasibility study.',
      positions: [
        {
          title: 'Power Systems Expert',
          qualifications: 'An advanced degree in electrical engineering.',
        },
      ],
    });
  });

  it('is null when the form says none of it, or was never read', () => {
    expect(noticeBrief(null)).toBeNull();
    expect(noticeBrief(details({}))).toBeNull();
  });
});

describe('renderNoticeBrief', () => {
  it('flattens and clips long texts, and names the positions it leaves out', () => {
    const long = `An advanced degree;\n\n• ${'experience '.repeat(200)}`;
    const text = renderNoticeBrief({
      expertise: [],
      objective: null,
      positions: Array.from({ length: 6 }, (_, index) => ({
        title: `Expert ${String(index + 1)}`,
        qualifications: index === 5 ? null : long,
      })),
    });
    expect(text).toContain('Key positions and their minimum qualifications');
    expect(text).toContain('- Expert 1: An advanced degree; • experience');
    expect(text).not.toContain('\n\n');
    expect(text).toContain('- Expert 4: ');
    expect(text).not.toContain('Expert 5');
    expect(text).toContain('…and 2 more positions on the tender page.');
  });

  it('stays within its budget, cutting whole lines', () => {
    const text = renderNoticeBrief(
      {
        expertise: ['A'.repeat(120)],
        objective: 'B'.repeat(600),
        positions: [{ title: 'Expert', qualifications: 'C'.repeat(800) }],
      },
      700,
    );
    expect(text.length).toBeLessThanOrEqual(700 + 40);
    expect(text.endsWith('…the rest is on the tender page.')).toBe(true);
  });
});
