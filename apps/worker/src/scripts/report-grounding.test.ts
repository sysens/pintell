import { describe, expect, it } from 'vitest';

import { summariseCorpusGrounding } from './corpus-grounding.js';
import { formatCorpusGrounding, parseReportArgs } from './report-grounding.js';

describe('parseReportArgs', () => {
  it('reads the whole database by default, as text', () => {
    expect(parseReportArgs([])).toEqual({ range: { from: null, to: null }, json: false });
  });

  it('takes months as separate or inline values, and --json', () => {
    expect(parseReportArgs(['--from', '2026-01', '--to=2026-09', '--json'])).toEqual({
      range: { from: '2026-01', to: '2026-09' },
      json: true,
    });
  });

  it.each([
    [['--from', '2026-13']],
    [['--to']],
    [['--from=2026-09', '--to=2026-01']],
    [['--since', '2026-01']],
    [['--json=yes']],
  ])('refuses %j', (argv) => {
    expect(() => parseReportArgs(argv)).toThrow(RangeError);
  });
});

describe('formatCorpusGrounding', () => {
  it('prints counts and rates per section, a dash where no rate exists', () => {
    const report = summariseCorpusGrounding(
      [
        {
          kind: 'requirement',
          layer: 'L3',
          source: 'adb',
          period: '2026-09',
          evidence: 'document',
          grounding: 'verified',
          count: 1_200,
        },
        {
          kind: 'expert_position',
          layer: 'L1',
          source: 'adb',
          period: '2026-09',
          evidence: 'body',
          grounding: 'unchecked',
          count: 3,
        },
      ],
      [{ status: 'ok', count: 7 }],
      { from: '2026-09', to: null },
    );
    const text = formatCorpusGrounding(report);
    expect(text).toContain('Grounding of stored extractions, 2026-09 to now');
    expect(text).toMatch(/^all\s+1,203\s+1,200\s+100\.0%\s+0\.0%\s+0\.3%$/m);
    expect(text).toMatch(/^ {2}L1\s+3\s+0\s+-\s+-\s+100\.0%$/m);
    expect(text).toContain('by notice source');
    expect(text).toContain('runs: 7 (ok 7, failed 0, running 0)');
  });

  it('says so when nothing is stored instead of printing empty sections', () => {
    const text = formatCorpusGrounding(summariseCorpusGrounding([], [], { from: null, to: null }));
    expect(text).toMatch(/^all\s+0\s+0\s+-\s+-\s+-$/m);
    expect(text).toContain('by layer\n  (nothing stored)');
  });
});
