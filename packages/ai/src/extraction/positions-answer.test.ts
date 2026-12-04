import { describe, expect, it } from 'vitest';

import { ScriptedClaude } from '../__fixtures__/claude.js';
import { jsonMessage } from '../__fixtures__/claude.js';
import { answer, expertRow } from './__fixtures__/answers.js';
import { BACKGROUND, QUALIFICATION_SECTION } from './__fixtures__/texts.js';
import { type DocumentChunk, selectChunks } from './document-chunks.js';
import { planDocument } from './documents.js';
import { extractionOutputFormat } from './output-schema.js';
import {
  type ExtractionRequest,
  POSITIONS_EFFORT,
  RequirementExtractor,
} from './requirement-extractor.js';

// An expert search reads a tender document for its positions alone, and a
// Request for Proposals states them where the prefilter's score does not
// look: the Data Sheet's points block and the Terms of Reference's staffing
// section. Shaped like the Moldova C24 supervision RFP (150 pages, 64 chunks).

const ROLES = ['team-leader', 'quantity-surveyor'];
const POINTS_QUOTE = 'Position K-1: Team Leader/Engineer’s Representative [30]';
const POINTS_BLOCK = `(iii) Key Experts’ qualifications and competence for the Assignment: ${POINTS_QUOTE} Position K-2: Material Engineer [20] Position K-3: Quantity Surveyor [20] Total points for criterion (iii): [70].`;

function extractor(client: ScriptedClaude): RequirementExtractor {
  return new RequirementExtractor(client, {}, { now: () => 0 });
}

describe('the positions answer', () => {
  const request: ExtractionRequest = {
    sourceText: POINTS_BLOCK,
    kind: 'document_chunk',
    roleSlugs: ROLES,
    chunk: { index: 3, total: 64 },
    answer: 'positions',
  };

  // At low effort Sonnet 5.5 returned 4 of 10, 2 of 9 and 4 of 15 positions of three sample TORs.
  it('reads positions at high effort and keeps the settings for the other answers', () => {
    const build = (answer: 'positions' | 'requirements') =>
      extractor(new ScriptedClaude([])).buildRequest({ ...request, answer });
    expect(build('positions').output_config?.effort).toBe(POSITIONS_EFFORT);
    expect(build('requirements').output_config?.effort).toBe('low');
  });

  it('asks for the positions and nothing else, in a schema a fraction of the full one', () => {
    const positions = extractionOutputFormat({
      roleSlugs: ROLES,
      withScopeSummary: true,
      answer: 'positions',
    });
    const all = extractionOutputFormat({ roleSlugs: ROLES, withScopeSummary: false });
    expect(Object.keys(positions.properties ?? {})).toEqual([
      'expertPositions',
      'extractionConfidence',
    ]);
    expect(JSON.stringify(positions).length).toBeLessThan(JSON.stringify(all).length / 2);
    // The default is unchanged: a reading that names no answer gets everything.
    expect(Object.keys(all.properties ?? {})).toContain('requirements');
  });

  it('tells the model why its answer has one list, and never asks for a summary', () => {
    const built = extractor(new ScriptedClaude([])).buildRequest({
      ...request,
      withScopeSummary: true,
    });
    const turn = built.messages[0]?.content;
    const text = typeof turn === 'string' ? turn : '';
    expect(text).toContain('Only the expert positions are wanted');
    expect(text).toContain('part 3 of 64');
    expect(Object.keys(built.output_config?.format?.schema.properties ?? {})).toEqual([
      'expertPositions',
      'extractionConfidence',
    ]);
  });

  it('reads an answer that carries positions alone into a full reading with empty lists', async () => {
    const client = new ScriptedClaude([
      jsonMessage({
        expertPositions: [
          expertRow('Team Leader/Engineer’s Representative', 'team-leader', POINTS_QUOTE, {
            code: 'K-1',
            isKeyExpert: 'yes',
            isTeamLeader: true,
            maxPoints: 30,
          }),
        ],
        extractionConfidence: 0.9,
      }),
    ]);
    const result = await extractor(client).extract(request);
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.value.requirements).toEqual([]);
    expect(result.value.evaluationCriteria).toEqual([]);
    expect(result.value.expertPositions).toHaveLength(1);
    expect(result.value.expertPositions[0]).toMatchObject({
      title: 'Team Leader/Engineer’s Representative',
      code: 'K-1',
      isKeyExpert: true,
      maxPoints: 30,
      // Silence on the wire is a null in the reading.
      education: null,
      generalExperienceYears: null,
    });
  });

  it('refuses a full answer where positions alone were asked for', async () => {
    // The full envelope has no place in this mode: its other lists would be dropped unseen.
    const client = new ScriptedClaude([jsonMessage({ expertPositions: 'none' })]);
    const result = await extractor(client).extract(request);
    expect(result.ok).toBe(false);
  });

  it('still reads a full answer when everything is asked for', async () => {
    const client = new ScriptedClaude([answer()]);
    const result = await extractor(client).extract({ ...request, answer: 'all' });
    expect(result.ok).toBe(true);
  });
});

describe('anchor chunks', () => {
  const chunk = (index: number, markers: string[]): DocumentChunk => ({
    index,
    total: 6,
    start: 0,
    end: 0,
    text: '',
    markers,
  });
  const chunks = [
    chunk(1, ['qualification', 'eligibility', 'shortlist']),
    chunk(2, ['position_points']),
    chunk(3, ['qualification', 'eligibility', 'shortlist', 'experience_years']),
    chunk(4, ['education', 'experience_years']),
    chunk(5, ['education', 'experience_years']),
    chunk(6, ['qualification', 'eligibility']),
  ];
  const indexes = (selected: readonly DocumentChunk[]) => selected.map((entry) => entry.index);

  it('reads the points block and the staffing section besides the cap, in document order', () => {
    expect(indexes(selectChunks(chunks, { maxChunks: 1, minScore: 2 }))).toEqual([3]);
    expect(
      indexes(selectChunks(chunks, { maxChunks: 1, minScore: 2, anchors: { points: 3 } })),
    ).toEqual([2, 3]);
    // Each kind up to its own limit: one staffing chunk of the two.
    expect(
      indexes(
        selectChunks(chunks, {
          maxChunks: 1,
          minScore: 2,
          anchors: { points: 3, staffing: 1 },
        }),
      ),
    ).toEqual([2, 3, 4]);
  });

  it('spends no anchor on a chunk the score already chose, and none when the limit is zero', () => {
    expect(
      indexes(
        selectChunks(chunks, { maxChunks: 6, minScore: 2, anchors: { points: 0, staffing: 0 } }),
      ),
    ).toEqual([1, 3, 4, 5, 6]);
    expect(
      indexes(
        selectChunks(chunks, { maxChunks: 6, minScore: 2, anchors: { points: 3, staffing: 6 } }),
      ),
    ).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it('finds a Data Sheet points block the qualification score alone would leave unread', () => {
    const text = [
      `${QUALIFICATION_SECTION} `.repeat(6),
      `${BACKGROUND} `.repeat(4),
      POINTS_BLOCK,
      `${BACKGROUND} `.repeat(4),
    ].join(' ');
    const sized = { wholeDocumentChars: 1000, chunkChars: 2000, maxChunks: 1 };
    const without = planDocument(text, { ...sized, maxPointsChunks: 0, maxStaffingChunks: 0 });
    expect(without.selected.some((entry) => entry.text.includes(POINTS_QUOTE))).toBe(false);
    const withAnchor = planDocument(text, { ...sized, maxPointsChunks: 1, maxStaffingChunks: 0 });
    expect(withAnchor.selected.some((entry) => entry.text.includes(POINTS_QUOTE))).toBe(true);
    expect(withAnchor.selected).toHaveLength(without.selected.length + 1);
  });
});
