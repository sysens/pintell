import { describe, expect, it } from 'vitest';

import {
  BOILERPLATE_DUPLICATES,
  chooseRepresentatives,
  DUPLICATE_SCAN,
  type PassageCandidate,
  titleWords,
} from './representative.js';

function candidate(chunkId: string, content: string, duplicates: number): PassageCandidate {
  return { chunkId, content, embedding: [0], duplicates };
}

const TITLE = 'Rehabilitation of Irrigation Canals in Fergana — Works Contract';

const boilerplate = candidate(
  'template',
  'Interested eligible bidders may obtain further information on irrigation from the office below.',
  31,
);
const figure = candidate('figure', 'Lot 1: US$1,250,000 net of the Bidders other commitments.', 0);
const work = candidate(
  'work',
  'Rehabilitation of 42 km of irrigation canals and pumping stations.',
  2,
);
const scope = candidate('scope', 'The canals serve 12,000 hectares of cotton fields.', 1);

describe('titleWords', () => {
  it('keeps the trade and drops the grammar every title shares', () => {
    expect(titleWords(TITLE)).toEqual(
      new Set(['rehabilitation', 'irrigation', 'canals', 'fergana']),
    );
  });

  it('ignores figures, which is where two copies of a template differ', () => {
    expect(titleWords('Lot 2 — US$ 1,250,000 (2024)')).toEqual(new Set());
  });

  it('reads Cyrillic and Uzbek Latin letters', () => {
    expect(titleWords('Реконструкция каналов')).toEqual(new Set(['реконструкция', 'каналов']));
  });
});

describe('chooseRepresentatives', () => {
  it('excludes boilerplate, then ranks what is left by topicality before rarity', () => {
    const chosen = chooseRepresentatives([boilerplate, figure, work, scope], TITLE, 3);
    expect(chosen.map((item) => item.chunkId)).toEqual(['work', 'scope', 'figure']);
    expect(chosen[0]).toMatchObject({
      topicality: 3,
      duplicates: 2,
      considered: 4,
      isBoilerplate: false,
    });
  });

  it('never lets a template paragraph win on a shared title word', () => {
    const chosen = chooseRepresentatives([boilerplate, figure], TITLE, 1);
    expect(chosen.map((item) => item.chunkId)).toEqual(['figure']);
  });

  it('falls back to the least common passage when everything is boilerplate, and says so', () => {
    const common = candidate(
      'common',
      'Bids must be delivered to the address below.',
      DUPLICATE_SCAN,
    );
    const lessCommon = candidate('less', 'Bid security is required.', BOILERPLATE_DUPLICATES + 1);
    const chosen = chooseRepresentatives([common, lessCommon], 'Lot 2', 2);
    expect(chosen.map((item) => item.chunkId)).toEqual(['less', 'common']);
    expect(chosen[1]?.isBoilerplate).toBe(true);
  });

  it('lets rarity decide alone when the title gives no signal, keeping the notice’s order on ties', () => {
    const a = candidate('a', 'First distinctive sentence.', 1);
    const b = candidate('b', 'Second distinctive sentence.', 1);
    const c = candidate('c', 'Third sentence.', 0);
    expect(chooseRepresentatives([a, b, c], 'Lot 2').map((item) => item.chunkId)).toEqual([
      'c',
      'a',
      'b',
    ]);
  });

  it('returns nothing for a notice with no embedded passages', () => {
    expect(chooseRepresentatives([], TITLE)).toEqual([]);
  });
});
