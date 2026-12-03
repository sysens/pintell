import { describe, expect, it } from 'vitest';

import { draft } from '../__fixtures__/bids.js';
import { NOTICE_BODY, scripted } from '../__fixtures__/layers.js';
import { type ExtractionDocument, layerResult } from './contract.js';
import { runExtraction } from './run.js';

describe('two rows of a criteria table read as one yes or no', () => {
  const KEY_ACTIVITIES =
    'Experience with the substantial completion of the following key activities: at least 100 valves.';
  const ESHS =
    'A Participant shall demonstrate experience with the satisfactory execution of key ESHS measures.';
  /** Section IV, named as the qualification criteria. */
  const SECTION_IV: ExtractionDocument = {
    id: 'doc-section-iv',
    kind: 'tor',
    url: 'https://example.org/section-iv.docx',
    text: `3.2 Specific Experience | ${KEY_ACTIVITIES} | Must meet requirement\n5.2 Specific ESHS Management Experience | ${ESHS} | Must meet requirement`,
    qualificationCriteria: true,
  };
  const declared = (label: string, quote: string) =>
    draft({
      key: 'specific_experience',
      label,
      expression: { kind: 'scalar', key: 'specific_experience', op: '==', value: true },
      evidenceQuote: quote,
    });

  async function read(document: ExtractionDocument, drafts: ReturnType<typeof draft>[]) {
    const proposals = drafts.map((item) => ({ draft: item, sourceDocumentId: document.id }));
    return runExtraction({
      layers: ['L3'],
      noticeBody: NOTICE_BODY,
      documents: [document],
      runners: { L3: scripted(layerResult({ requirements: proposals })).run },
    });
  }

  it('keeps the second under a key of its own (EBRD-43047855)', async () => {
    const outcome = await read(SECTION_IV, [
      declared('Specific experience in key activities', KEY_ACTIVITIES),
      declared('Specific ESHS management experience', ESHS),
    ]);
    expect(outcome.requirements.map((item) => [item.draft.key, item.draft.expression])).toEqual([
      [
        'specific_experience',
        { kind: 'scalar', key: 'specific_experience', op: '==', value: true },
      ],
      [
        'other:demonstrate_experience_satisfactory_execution_key',
        {
          kind: 'scalar',
          key: 'other:demonstrate_experience_satisfactory_execution_key',
          op: '==',
          value: true,
        },
      ],
    ]);
    expect(outcome.requirements.every((item) => item.grounding === 'verified')).toBe(true);
    expect(outcome.superseded).toBe(0);
  });

  it('names the key from the quote, which every reading copies alike, and numbers a repeat', async () => {
    const first = await read(SECTION_IV, [
      declared('Specific experience', KEY_ACTIVITIES),
      declared('ESHS management experience', ESHS),
      declared('ESHS on two contracts', `${ESHS.slice(0, -1)} on two contracts.`),
    ]);
    expect(first.requirements.map((item) => item.draft.key)).toEqual([
      'specific_experience',
      'other:demonstrate_experience_satisfactory_execution_key',
      'other:demonstrate_experience_satisfactory_execution_key_2',
    ]);
    // Reworded labels, the same quotes: the same keys, so the same criterion ids.
    const again = await read(SECTION_IV, [
      declared('Key activities', KEY_ACTIVITIES),
      declared('Specific ESHS Management Experience', ESHS),
    ]);
    expect(again.requirements.map((item) => item.draft.key)).toEqual(
      first.requirements.slice(0, 2).map((item) => item.draft.key),
    );
  });

  it('is still one row when the same sentence is read twice', async () => {
    const outcome = await read(SECTION_IV, [
      declared('Specific ESHS experience', ESHS),
      declared('ESHS management experience', ESHS),
    ]);
    expect(outcome.requirements).toHaveLength(1);
    expect(outcome.superseded).toBe(1);
  });

  it('is still one row outside a document named as the criteria', async () => {
    const terms = { ...SECTION_IV, id: 'doc-tor', qualificationCriteria: false };
    const outcome = await read(terms, [
      declared('Specific experience in key activities', KEY_ACTIVITIES),
      declared('Specific ESHS management experience', ESHS),
    ]);
    expect(outcome.requirements).toHaveLength(1);
    expect(outcome.superseded).toBe(1);
  });

  it('is still one row for a tree that tests something, not a declaration', async () => {
    const counted = (quote: string) =>
      draft({
        key: 'similar_contracts_count',
        expression: { kind: 'count', entity: 'contracts', op: '>=', value: 1 },
        evidenceQuote: quote,
      });
    const outcome = await read(SECTION_IV, [counted(KEY_ACTIVITIES), counted(ESHS)]);
    expect(outcome.requirements).toHaveLength(1);
  });

  describe('beside another document', () => {
    const MANAGER = 'Project Manager - experience in managing similar contracts.';
    /** Section VI, not the criteria: it states what a key expert must have. */
    const sectionVi = (url: string): ExtractionDocument => ({
      id: 'doc-section-vi',
      kind: 'tor',
      url,
      text: `Key personnel. ${MANAGER} Filler describing the works.`,
    });
    const criteria = (url: string): ExtractionDocument => ({ ...SECTION_IV, url });

    /** Each document read in the order the URLs give, with the rows of its own reading. */
    async function readBoth(documents: ExtractionDocument[]) {
      const results = documents.map((document) =>
        layerResult({
          requirements: [
            {
              draft:
                document.id === 'doc-section-vi'
                  ? declared('Project Manager experience', MANAGER)
                  : declared('Specific experience in key activities', KEY_ACTIVITIES),
              sourceDocumentId: document.id,
            },
          ],
        }),
      );
      return runExtraction({
        layers: ['L3'],
        noticeBody: NOTICE_BODY,
        documents,
        runners: { L3: scripted(...results).run },
      });
    }

    it('never loses a row of the criteria to a row another document read first (EBRD-42568721)', async () => {
      const outcome = await readBoth([
        sectionVi('https://example.org/a-section-vi.docx'),
        criteria('https://example.org/b-section-iv.docx'),
      ]);
      expect(outcome.requirements.map((item) => [item.sourceDocumentId, item.draft.key])).toEqual([
        ['doc-section-vi', 'specific_experience'],
        ['doc-section-iv', 'other:experience_substantial_completion_following_key'],
      ]);
      expect(outcome.superseded).toBe(0);
    });

    it('still drops another document’s row of the same tree after the criteria', async () => {
      const outcome = await readBoth([
        criteria('https://example.org/a-section-iv.docx'),
        sectionVi('https://example.org/b-section-vi.docx'),
      ]);
      expect(outcome.requirements.map((item) => item.sourceDocumentId)).toEqual(['doc-section-iv']);
      expect(outcome.superseded).toBe(1);
    });
  });
});
