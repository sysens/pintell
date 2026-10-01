import { describe, expect, it } from 'vitest';

import {
  classifyCategory,
  describeCategoryGuess,
  rulesMayOverwrite,
  shouldApplyRulesGuess,
} from './categories.js';

describe('classifyCategory', () => {
  it('reads construction from the description', () => {
    const guess = classifyCategory({
      description: 'Construction of new WWTP, sewerage networks and pumping stations',
    });
    expect(guess.category).toBe('construction');
    expect(guess.source).toBe('rules');
  });

  it('reads supply from the description', () => {
    const guess = classifyCategory({
      description: 'Procurement of office and laboratory furniture for the Institute',
    });
    expect(guess.category).toBe('supply');
  });

  it('reads consulting from the individual consultant method', () => {
    const guess = classifyCategory({
      description: 'Senior Consultant - Waste Management Policy',
      procurementMethodCode: 'INDV',
    });
    expect(guess.category).toBe('consulting');
  });

  it('lets IT beat supply when technology dominates', () => {
    const guess = classifyCategory({
      description: 'Supply and Installation of Enterprise Backup & Recovery Software Solution',
    });
    expect(guess.category).toBe('it');
  });

  it('treats the procurement group as a signal', () => {
    expect(classifyCategory({ description: 'Assignment', procurementGroup: 'CS' }).category).toBe(
      'consulting',
    );
  });

  it('leaves unclassifiable text unknown with zero confidence', () => {
    const guess = classifyCategory({ description: 'Lot 3' });
    expect(guess.category).toBe('unknown');
    expect(guess.confidence).toBe(0);
    expect(describeCategoryGuess(guess)).toBe('no keyword or method signal');
  });

  it('bounds confidence to 0..1', () => {
    const guess = classifyCategory({
      description: 'Construction of a bridge; civil works; rehabilitation of road works',
    });
    expect(guess.confidence).toBeGreaterThan(0);
    expect(guess.confidence).toBeLessThanOrEqual(1);
  });

  it('counts the title double and truncates the body', () => {
    const body = `${'filler '.repeat(700)} supply of vehicles`;
    expect(classifyCategory({ description: 'Lot 2', noticeText: body }).category).toBe('unknown');
    expect(
      classifyCategory({ description: 'Lot 2', noticeText: 'supply of vehicles' }).category,
    ).toBe('supply');
  });

  it('reads the IT and works vocabulary the agent review found missing', () => {
    expect(classifyCategory({ description: 'Procurement of laptops and servers' }).category).toBe(
      'it',
    );
    expect(
      classifyCategory({ description: 'Asphalting of 5th category village roads' }).category,
    ).toBe('construction');
  });

  it('matches the non-consulting keyword the legacy table could never match', () => {
    const guess = classifyCategory({ description: 'Non-consulting services for the PIU' });
    expect(guess.category).toBe('services');
    // `consulting serv` inside the same words must not vote for consulting.
    expect(guess.runnerUp).toBeNull();
  });
});

describe('procurement group overrules the keywords (CS/GO/CW only)', () => {
  it('keeps a works contract out of consulting although it mentions an audit', () => {
    // OP00460089: pump supply and installation, tendered as civil works,
    // classified consulting on "energy audit", then shown at the top of a
    // real audit tender's competitor panel.
    const guess = classifyCategory({
      description:
        'The detailed energy audit, supply, and installation of distribution pumps and boosters',
      procurementGroup: 'CW',
    });
    expect(guess.category).toBe('construction');
    expect(guess.overrule).toEqual({ kind: 'group', code: 'CW', keywordWinner: 'consulting' });
    expect(describeCategoryGuess(guess)).toContain('overruled');
  });

  it('keeps a supervision consultancy in consulting', () => {
    const guess = classifyCategory({
      description: 'Consulting Services for Construction Supervision of road works',
      procurementGroup: 'CS',
    });
    expect(guess.category).toBe('consulting');
  });

  it('lets IT survive a goods code rather than collapsing into supply', () => {
    const guess = classifyCategory({
      description: 'Supply and Installation of Enterprise Backup & Recovery Software Solution',
      procurementGroup: 'GO',
    });
    expect(guess.category).toBe('it');
  });

  it('lets the non-consulting code only hint (49% agreement)', () => {
    const guess = classifyCategory({
      description: 'Construction of a bridge; civil works; earthworks',
      procurementGroup: 'NC',
    });
    expect(guess.category).toBe('construction');
    expect(guess.overrule).toBeNull();
  });

  it('reports the confidence of what was chosen, not of what was rejected', () => {
    const guess = classifyCategory({
      description: 'The detailed energy audit of the pumping station',
      procurementGroup: 'CW',
    });
    expect(guess.category).toBe('construction');
    expect(guess.confidence).toBeLessThan(0.5);
  });
});

describe('goods and works methods veto consulting', () => {
  it('moves an ICB notice filed as consulting to the keyword runner-up', () => {
    const guess = classifyCategory({
      description: 'Technical assistance and advisory services for equipment maintenance',
      procurementMethodCode: 'ICB',
    });
    expect(guess.category).toBe('supply');
    expect(guess.overrule).toEqual({ kind: 'method', code: 'ICB', keywordWinner: 'consulting' });
  });

  it('leaves the notice unknown when consulting was the only signal', () => {
    const guess = classifyCategory({
      description: 'Technical assistance',
      procurementMethodCode: 'RFB',
    });
    expect(guess.category).toBe('unknown');
    expect(guess.confidence).toBe(0);
  });

  it('defers to an explicit consulting group code', () => {
    const guess = classifyCategory({
      description: 'Technical assistance',
      procurementMethodCode: 'ICB',
      procurementGroup: 'CS',
    });
    expect(guess.category).toBe('consulting');
  });
});

describe('re-running the rules', () => {
  const confident = classifyCategory({
    description: 'Construction of rural roads in Samarkand region',
  });
  const lost = classifyCategory({ description: 'Lot 3' });

  it('only overwrites rows the rules decided (or nobody did)', () => {
    expect(rulesMayOverwrite('rules')).toBe(true);
    expect(rulesMayOverwrite(null)).toBe(true);
    expect(rulesMayOverwrite('manual')).toBe(false);
    expect(rulesMayOverwrite('ai')).toBe(false);
    expect(rulesMayOverwrite('agent')).toBe(false);
  });

  it('never replaces a recorded direction with unknown', () => {
    expect(shouldApplyRulesGuess('rules', confident)).toBe(true);
    expect(shouldApplyRulesGuess('rules', lost)).toBe(false);
    expect(shouldApplyRulesGuess('manual', confident)).toBe(false);
  });
});
