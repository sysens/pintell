import type { ConsultingSubcategory, TenderCategory } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

import { classifySubcategory, describeSubcategoryGuess } from './subcategories.js';

// Two calibration mistakes are pinned here so they cannot come back: a bare
// `procurement` keyword matched every notice through the Bank's boilerplate (it
// put 32% of consulting into legal), and single generic words were matched
// against the multi-page body rather than the title.

function sub(description: string, noticeText = ''): ConsultingSubcategory | null {
  return classifySubcategory({ category: 'consulting', description, noticeText }).subcategory;
}

describe('scope', () => {
  it.each<TenderCategory>(['construction', 'supply', 'services', 'it', 'other', 'unknown'])(
    'does not split %s',
    (category) => {
      const guess = classifySubcategory({ category, description: 'Audit of financial statements' });
      expect(guess.subcategory).toBeNull();
      expect(describeSubcategoryGuess(guess)).toBe('not consulting');
    },
  );
});

describe('English', () => {
  it.each<[string, ConsultingSubcategory]>([
    ['Consulting services for construction supervision of the road', 'engineering'],
    ['External audit of the financial statements for FY2025', 'audit'],
    ['Environmental and Social Impact Assessment for the dam', 'environment_social'],
    ['Capacity building and training of trainers programme', 'training'],
    ['Baseline survey and impact evaluation of the programme', 'research'],
    ['Development of a Management Information System', 'it_advisory'],
    ['Procurement Specialist', 'legal_procurement'],
    ['Project Implementation Unit management support', 'management'],
  ])('reads "%s" as %s', (description, expected) => {
    expect(sub(description)).toBe(expected);
  });
});

describe('multilingual', () => {
  it('reads French', () => {
    expect(sub('Surveillance et Contrôle des travaux de réhabilitation')).toBe('engineering');
    expect(sub("Recrutement d'un cabinet pour l'audit financier du projet")).toBe('audit');
    expect(sub('Renforcement des capacités des agents')).toBe('training');
  });

  it('folds accents and ligatures', () => {
    // `œuvre` must not break into a token the rules cannot see.
    expect(sub('Appui à la mise en œuvre du projet')).toBe('management');
  });

  it('reads Spanish', () => {
    expect(sub('Auditoría externa de los estados financieros')).toBe('audit');
    expect(sub('Especialista en adquisiciones para la unidad')).toBe('legal_procurement');
  });

  it('reads Portuguese', () => {
    expect(sub('Serviços de consultoria especializada em engenharia')).toBe('engineering');
  });
});

describe('boilerplate', () => {
  const BOILERPLATE =
    'The consultant will be selected in accordance with the procurement procedures set out in the World ' +
    'Bank Procurement Regulations for IPF Borrowers. Interested parties must comply with the legal ' +
    'requirements of the Borrower and submit their expression of interest.';

  it('does not let a body word outvote the subject in the title', () => {
    expect(sub("Recrutement d'un topographe pour les travaux", BOILERPLATE)).toBe('engineering');
  });

  it('answers other, not a confident guess, from boilerplate alone', () => {
    expect(sub('Consulting services', BOILERPLATE)).toBe('other');
  });

  it('still reads multi-word phrases from the body', () => {
    expect(
      sub(
        'Recruitment of a firm',
        'The assignment covers construction supervision of the new bypass, including a bill of quantities.',
      ),
    ).toBe('engineering');
  });

  it('ignores a single generic word that only occurs in the body', () => {
    expect(sub('Recruitment of a firm', 'The auditor will review.')).toBe('other');
  });
});

describe('confidence', () => {
  it('falls back to other on a weak winner', () => {
    const guess = classifySubcategory({
      category: 'consulting',
      description: 'Consulting services for the project',
    });
    expect(guess.subcategory).toBe('other');
  });

  it('keeps the weak leader for the trace when four buckets tie', () => {
    // Four sub-directions at 8 each (share 0.25, strength 0.5 -> 0.125); the
    // earliest in table order leads a tie.
    const guess = classifySubcategory({
      category: 'consulting',
      description: 'Digital gender workshop coordination',
    });
    expect(guess).toMatchObject({
      subcategory: 'other',
      leader: 'environment_social',
      weak: true,
      confidence: 0.125,
    });
    expect(describeSubcategoryGuess(guess)).toMatch(/^weak signal \(score=8/);
  });

  it('scores a clear title high', () => {
    const guess = classifySubcategory({
      category: 'consulting',
      description: 'External audit of the financial statements, audit report',
    });
    expect(guess.subcategory).toBe('audit');
    expect(guess.confidence).toBeGreaterThan(0.5);
  });

  it('names the runner-up in the trace', () => {
    const guess = classifySubcategory({
      category: 'consulting',
      description: 'Training and capacity building on environmental safeguards',
    });
    expect(describeSubcategoryGuess(guess)).toContain('score=');
    expect(guess.runnerUp).not.toBeNull();
  });
});
