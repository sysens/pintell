import { describe, expect, it } from 'vitest';

import {
  BACKGROUND,
  QUALIFICATION_SECTION,
  REAL_QUOTE,
  RUSSIAN_TOR,
} from './__fixtures__/texts.js';
import { chunkDocument, documentUnits, MAX_UNIT_CHARS, selectChunks } from './document-chunks.js';
import {
  DOCUMENT_DEFAULTS,
  type DocumentCandidate,
  documentRefusal,
  planDocument,
  selectNoticeDocuments,
} from './documents.js';
import { sentences } from './sentences.js';

const TEXT = `${BACKGROUND} ${QUALIFICATION_SECTION} ${BACKGROUND}`;
const UNITS = documentUnits(TEXT);
const chunks = (chunkChars = 600, overlapUnits = 2) =>
  chunkDocument(TEXT, UNITS, { chunkChars, overlapUnits });

describe('chunk boundaries', () => {
  it('makes every chunk a literal slice of the document', () => {
    for (const chunk of chunks()) {
      expect(TEXT.slice(chunk.start, chunk.end)).toBe(chunk.text);
      expect(TEXT).toContain(chunk.text);
    }
  });

  it('never begins or ends a chunk inside a word', () => {
    for (const chunk of chunks()) {
      if (chunk.start > 0) {
        expect(TEXT.charAt(chunk.start - 1)).toMatch(/\s/);
      }
      if (chunk.end < TEXT.length) {
        expect(TEXT.charAt(chunk.end)).toMatch(/\s/);
      }
    }
  });

  it('keeps every sentence whole in some chunk, so no quote spans a cut', () => {
    const all = chunks();
    for (const sentence of sentences(TEXT)) {
      expect(
        all.some((chunk) => chunk.text.includes(sentence)),
        sentence.slice(0, 60),
      ).toBe(true);
    }
    expect(all.some((chunk) => chunk.text.includes(REAL_QUOTE))).toBe(true);
  });

  it('overlaps adjacent chunks rather than abutting them', () => {
    const all = chunks(1800, 2);
    expect(all.length).toBeGreaterThan(1);
    for (let index = 1; index < all.length; index += 1) {
      expect(all[index]?.start).toBeLessThan(all[index - 1]?.end ?? 0);
    }
  });

  it('breaks text with no sentence boundaries into bounded units', () => {
    const units = documentUnits('word '.repeat(2000).trim());
    expect(units.length).toBeGreaterThan(1);
    expect(units.every((unit) => unit.end - unit.start <= MAX_UNIT_CHARS)).toBe(true);
  });

  it('does not stall on an overlap too large for the next unit', () => {
    expect(
      chunkDocument(TEXT, UNITS, { chunkChars: 300, overlapUnits: 20 }).length,
    ).toBeGreaterThan(1);
  });
});

describe('selection', () => {
  it('scores the qualification section above the background', () => {
    const text = `${BACKGROUND} ${QUALIFICATION_SECTION}`;
    const scored = chunkDocument(text, documentUnits(text), { chunkChars: 900, overlapUnits: 1 });
    const best = [...scored].sort((a, b) => b.markers.length - a.markers.length)[0];
    expect(best?.text).toContain('Qualification Requirements');
    expect(best?.markers.length).toBeGreaterThanOrEqual(DOCUMENT_DEFAULTS.minScore);
  });

  it('reads Russian marker families — Unicode word boundaries, not ASCII ones', () => {
    expect(planDocument(RUSSIAN_TOR.repeat(3)).selected.length).toBe(1);
    const markers = planDocument(RUSSIAN_TOR.repeat(3)).selected[0]?.markers ?? [];
    expect(markers).toEqual(
      expect.arrayContaining([
        'qualification',
        'threshold',
        'experience_years',
        'education',
        'credential',
      ]),
    );
  });

  it('keeps document order', () => {
    const text = `${QUALIFICATION_SECTION} ${BACKGROUND} ${QUALIFICATION_SECTION}`;
    const scored = chunkDocument(text, documentUnits(text), { chunkChars: 700, overlapUnits: 1 });
    const selected = selectChunks(scored, { maxChunks: 3, minScore: 2 });
    expect(selected.map((chunk) => chunk.index)).toEqual(
      [...selected.map((chunk) => chunk.index)].sort((a, b) => a - b),
    );
  });

  it('falls back to score 1 rather than silencing a document', () => {
    const one = 'The consultant has worked in the water sector for 10 years. ';
    const plan = planDocument(one.repeat(5));
    expect(plan.selected).toHaveLength(1);
    expect(plan.selected[0]?.markers).toEqual(['experience_years']);
  });
});

describe('planning a document', () => {
  it('sends a document that fits whole, background included', () => {
    const plan = planDocument(`${BACKGROUND} ${QUALIFICATION_SECTION}`);
    expect(plan.wholeDocument).toBe(true);
    expect(plan.selected).toHaveLength(1);
    expect(plan.selected[0]?.text).toContain('Vakhsh Cascade');
    expect(plan.selectedChars).toBe(plan.documentChars);
  });

  it('sends a 180-page document whole, and chunks only a text past the extraction cap', () => {
    const unit = `${BACKGROUND} ${QUALIFICATION_SECTION} `;
    const sized = (chars: number) => unit.repeat(Math.ceil(chars / unit.length));
    const long = planDocument(sized(340_000));
    expect(long.documentChars).toBeLessThanOrEqual(DOCUMENT_DEFAULTS.wholeDocumentChars);
    expect(long.wholeDocument).toBe(true);
    expect(long.selected).toHaveLength(1);
    expect(long.selectedChars).toBe(long.documentChars);
    expect(long.chunkCapReached).toBe(false);

    const longer = planDocument(sized(DOCUMENT_DEFAULTS.wholeDocumentChars + 1));
    expect(longer.wholeDocument).toBe(false);
    expect(longer.selectedChars).toBeLessThan(longer.documentChars);
  });

  it('spends nothing on a document with no qualification language', () => {
    expect(planDocument(BACKGROUND.repeat(3)).selected).toEqual([]);
  });

  it('spends nothing on minified asset text', () => {
    expect(
      planDocument('.Button__btn--38SD2{background-color:var(--vkui-accent)}'.repeat(400)).selected,
    ).toEqual([]);
  });

  it('falls back to chunking a document too large to send, and records the cap', () => {
    const plan = planDocument(`${QUALIFICATION_SECTION} `.repeat(40), {
      wholeDocumentChars: 1000,
      chunkChars: 2000,
      maxChunks: 2,
      // The cap alone: the chunks read besides it are covered in positions-answer.test.ts.
      maxPointsChunks: 0,
      maxStaffingChunks: 0,
    });
    expect(plan.wholeDocument).toBe(false);
    expect(plan.selected).toHaveLength(2);
    expect(plan.chunkCapReached).toBe(true);
    expect(plan.selectedChars).toBeLessThan(plan.documentChars);
  });
});

describe('which documents are read', () => {
  const doc = (
    id: string,
    kind: DocumentCandidate['kind'],
    text: string,
    status: DocumentCandidate['status'] = 'fetched',
  ): DocumentCandidate => ({ id, kind, status, text });

  it('refuses without a request what the harvester could not read', () => {
    expect(documentRefusal(doc('a', 'tor', 'x'.repeat(5000), 'no_text'))).toBe('no_text_layer');
    expect(documentRefusal(doc('b', 'tor', '', 'access_denied'))).toBe('not_fetched');
    expect(documentRefusal(doc('c', 'tor', 'Terms of Reference. Annex 1.'))).toBe('too_short');
    expect(documentRefusal(doc('d', 'tor', ' '.repeat(500)))).toBe('empty_text');
    expect(documentRefusal(doc('e', 'tor', QUALIFICATION_SECTION))).toBeNull();
  });

  it('leaves an RFP section out while RFP_IN_TOR_COMPLIANCE is off', () => {
    const documents = [
      doc('rfp', 'rfp_section', QUALIFICATION_SECTION),
      doc('tor', 'tor', QUALIFICATION_SECTION),
    ];
    expect(selectNoticeDocuments(documents).selected.map((document) => document.id)).toEqual([
      'rfp',
      'tor',
    ]);
    expect(selectNoticeDocuments(documents, { rfpInTor: false }).refused).toEqual([
      { id: 'rfp', refusal: 'outside_compliance' },
    ]);
  });

  it('prefers the TOR, then the fuller copy, and reads at most three', () => {
    const selection = selectNoticeDocuments([
      doc('pad', 'project_doc', BACKGROUND.repeat(5)),
      doc('other', 'other', BACKGROUND.repeat(9)),
      doc('tor-short', 'tor', QUALIFICATION_SECTION),
      doc('tor-full', 'tor', QUALIFICATION_SECTION.repeat(4)),
      doc('scan', 'tor', QUALIFICATION_SECTION, 'no_text'),
    ]);
    expect(selection.selected.map((document) => document.id)).toEqual([
      'tor-full',
      'tor-short',
      'pad',
    ]);
    expect(selection.skipped).toEqual(['other']);
    expect(selection.refused).toEqual([{ id: 'scan', refusal: 'no_text_layer' }]);
  });

  it('reads the qualification criteria besides, Section VI first, and no drawing beside them', () => {
    const selection = selectNoticeDocuments([
      {
        ...doc('specification', 'tor', QUALIFICATION_SECTION.repeat(9)),
        names: ['Annex.zip', 'TS_Part 3_Mechanical Works.docx'],
      },
      {
        ...doc('drawings', 'tor', QUALIFICATION_SECTION.repeat(8)),
        names: ['VI - Requirements - Part 3 Drawings.pdf', null],
      },
      {
        ...doc('requirements', 'tor', QUALIFICATION_SECTION.repeat(7)),
        names: ['VI - Requirements.docx', null],
      },
      {
        ...doc('criteria', 'rfp_section', QUALIFICATION_SECTION),
        names: [null, 'IV - Eligibility and Qualification Criteria (W).docx'],
      },
    ]);
    // Drawings are read only by a notice that holds nothing else (`documentRoles`).
    expect(selection.selected.map((document) => document.id)).toEqual([
      'criteria',
      'requirements',
      'specification',
    ]);
    expect(selection.skipped).toEqual(['drawings']);
  });

  it('reads a document once, though it is linked in Russian and in English', () => {
    const selection = selectNoticeDocuments([
      {
        ...doc('ru', 'tor', QUALIFICATION_SECTION.repeat(3)),
        names: [null, 'VI - Requirements (W) RUS.docx'],
      },
      {
        ...doc('en', 'tor', QUALIFICATION_SECTION.repeat(3)),
        names: [null, 'VI - Requirements (W) ENG.docx'],
      },
      { ...doc('annex', 'tor', QUALIFICATION_SECTION), names: [null, 'Annex 1.docx'] },
    ]);
    expect(selection.selected.map((document) => document.id)).toEqual(['en', 'annex']);
    expect(selection.skipped).toEqual(['ru']);
  });
});
