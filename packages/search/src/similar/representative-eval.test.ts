import { describe, expect, it } from 'vitest';

import { mockDb } from '../__fixtures__/sql.js';
import { BOILERPLATE_DUPLICATES, DUPLICATE_SCAN, type PassageCandidate } from './representative.js';
import {
  measureNotice,
  median,
  sampleNoticesQuery,
  summariseEvaluation,
  summariseStrategy,
} from './representative-eval.js';

function candidate(chunkId: string, content: string, duplicates: number): PassageCandidate {
  return { chunkId, content, embedding: [0], duplicates };
}

const TITLE = 'Rehabilitation of Irrigation Canals in Fergana';
const TEMPLATE = candidate(
  'template',
  'Interested eligible bidders may obtain further information from the office below.',
  DUPLICATE_SCAN,
);
const WORK = candidate('work', 'Rehabilitation of 42 km of irrigation canals.', 1);

describe('median', () => {
  it('takes the middle value, or the mean of the middle two', () => {
    expect(median([5, 1, 3])).toBe(3);
    expect(median([4, 1, 3, 2])).toBe(2.5);
    expect(median([])).toBeNull();
  });
});

describe('measureNotice', () => {
  it('scores the first passage against the one the panel would match on', () => {
    expect(measureNotice('OP1', TITLE, [TEMPLATE, WORK])).toEqual({
      noticeId: 'OP1',
      first: { duplicates: DUPLICATE_SCAN, topicality: 0 },
      chosen: { duplicates: 1, topicality: 3, content: WORK.content, considered: 2 },
    });
  });

  it('skips a notice without embedded passages', () => {
    expect(measureNotice('OP2', TITLE, [])).toBeNull();
  });
});

describe('summariseStrategy', () => {
  it('reports typical commonness, the boilerplate and distinctive shares and topicality', () => {
    const summary = summariseStrategy([
      { duplicates: DUPLICATE_SCAN, topicality: 0 },
      { duplicates: BOILERPLATE_DUPLICATES, topicality: 1 },
      { duplicates: 0, topicality: 2 },
      { duplicates: 3, topicality: 0 },
    ]);
    expect(summary).toEqual({
      medianDuplicates: (3 + BOILERPLATE_DUPLICATES) / 2,
      meanDuplicates: 12.8,
      boilerplateRate: 0.25,
      distinctiveRate: 0.5,
      onTopicRate: 0.5,
    });
  });

  it('reports no figure, rather than zero, over nothing', () => {
    expect(summariseStrategy([])).toEqual({
      medianDuplicates: null,
      meanDuplicates: null,
      boilerplateRate: null,
      distinctiveRate: null,
      onTopicRate: null,
    });
  });
});

describe('summariseEvaluation', () => {
  it('counts the notices where the choice is rarer, and where topicality won', () => {
    const rarer = measureNotice('OP1', TITLE, [TEMPLATE, WORK]);
    const topical = measureNotice('OP2', TITLE, [
      candidate('figure', 'Lot 1: US$1,250,000.', 0),
      candidate('canals', 'The canals serve 12,000 hectares.', 2),
    ]);
    const same = measureNotice('OP3', TITLE, [WORK]);
    const measures = [rarer, topical, same].filter((measure) => measure !== null);
    const evaluation = summariseEvaluation(measures, 5);
    expect(evaluation).toMatchObject({
      requested: 5,
      measured: 3,
      ceiling: DUPLICATE_SCAN,
      moreDistinctive: 1,
      lessDistinctive: 1,
    });
    expect(evaluation.first.boilerplateRate).toBe(0.333);
    expect(evaluation.chosen.boilerplateRate).toBe(0);
  });
});

describe('sampleNoticesQuery', () => {
  it('reads indexed notices with enough passages in a stable order', () => {
    const { sql, params } = sampleNoticesQuery(mockDb, 30).toSQL();
    expect(sql).toBe(
      'select "notice_id" from "indexed_sources" where ("indexed_sources"."kind" = $1 and "indexed_sources"."status" = $2 and "indexed_sources"."chunk_count" >= $3 and "indexed_sources"."notice_id" is not null) order by "indexed_sources"."source_key" asc limit $4',
    );
    expect(params).toEqual(['notice', 'indexed', 3, 30]);
  });

  it('refuses a sample that is not a positive whole number', () => {
    expect(() => sampleNoticesQuery(mockDb, 0)).toThrow(RangeError);
    expect(() => sampleNoticesQuery(mockDb, 2.5)).toThrow(RangeError);
  });
});
