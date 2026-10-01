import { describe, expect, it } from 'vitest';

import { DUPLICATE_SCAN } from '../similar/representative.js';
import { measureNotice, summariseEvaluation } from '../similar/representative-eval.js';
import { databaseUrl, formatEvaluation, parseEvalArgs } from './eval-representative.js';

describe('parseEvalArgs', () => {
  it('measures thirty notices as text by default', () => {
    expect(parseEvalArgs([])).toEqual({ sample: 30, show: false, json: false });
  });

  it('takes the sample as a separate or inline value, with --show and --json', () => {
    expect(parseEvalArgs(['--sample', '40', '--show'])).toEqual({
      sample: 40,
      show: true,
      json: false,
    });
    expect(parseEvalArgs(['--sample=5', '--json'])).toMatchObject({ sample: 5, json: true });
  });

  it.each([[['--sample', '0']], [['--sample']], [['--sample=2.5']], [['--limit', '3']]])(
    'refuses %j',
    (argv) => {
      expect(() => parseEvalArgs(argv)).toThrow(RangeError);
    },
  );
});

describe('databaseUrl', () => {
  it('accepts a postgres URL and never echoes a bad one', () => {
    expect(databaseUrl({ DATABASE_URL: ' postgres://app:secret@db:5432/pintell ' })).toBe(
      'postgres://app:secret@db:5432/pintell',
    );
    expect(() => databaseUrl({ DATABASE_URL: 'mysql://root:hunter2@db/app' })).toThrow(
      /^DATABASE_URL must be set to a postgres:\/\/ URL/,
    );
    expect(() => databaseUrl({})).toThrow(Error);
  });
});

describe('formatEvaluation', () => {
  const measure = measureNotice('OP00456288', 'Irrigation Canals', [
    {
      chunkId: 'template',
      content: 'Bidders may obtain further information.',
      embedding: [0],
      duplicates: DUPLICATE_SCAN,
    },
    {
      chunkId: 'work',
      content: 'Rehabilitation of 42 km of irrigation\n canals.',
      embedding: [0],
      duplicates: 1,
    },
  ]);
  const measures = measure === null ? [] : [measure];
  const evaluation = summariseEvaluation(measures, 30);

  it('compares both strategies the way the legacy command did', () => {
    const text = formatEvaluation(evaluation, measures, false);
    expect(text).toContain(
      `Measured 1 of 30 notices (up to 12 candidates each, ceiling ${String(DUPLICATE_SCAN)})`,
    );
    expect(text).toMatch(
      /first passage \(the centroid it replaced\)\n {2}median duplicates\s+40\.0/,
    );
    expect(text).toMatch(/chosen passage \(current\)\n {2}median duplicates\s+1\.0/);
    expect(text).toMatch(/boilerplate rate\s+100%/);
    expect(text).toContain('more distinctive on 1/1 notices (100%)');
    expect(text).not.toContain('OP00456288');
  });

  it('shows the chosen passage on one line with --show', () => {
    const text = formatEvaluation(evaluation, measures, true);
    expect(text).toContain('  OP00456288  dup=  1  Rehabilitation of 42 km of irrigation canals.');
  });
});
