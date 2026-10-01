import { describe, expect, it } from 'vitest';

import type { NoticeDraft } from './draft';
import { emptyDraft, newCostItem, newDocumentLink, newPosition } from './empty-draft';
import { checkDraft, rowFieldKey, visibleProblems, type DraftProblems } from './validate';

const base = (): NoticeDraft => ({
  ...emptyDraft(),
  title: 'Road rehabilitation in Fergana',
  country: 'Uzbekistan',
});

function problemsOf(draft: NoticeDraft): DraftProblems {
  const check = checkDraft(draft);
  if (check.ok) {
    throw new Error('Expected the draft to have problems.');
  }
  return check.problems;
}

describe('required fields', () => {
  it('needs only a title and a country', () => {
    const problems = problemsOf({ ...emptyDraft(), title: '   ' });
    expect(problems.get('title')).toEqual({ code: 'required' });
    expect(problems.get('country')).toEqual({ code: 'required' });
    expect([...problems.keys()].sort()).toEqual(['country', 'title']);

    expect(checkDraft(base()).ok).toBe(true);
  });

  it('shows problems only after a save attempt, except a bank number the bank cannot have issued', () => {
    const check = checkDraft({
      ...emptyDraft(),
      source: 'adb',
      bankNoticeNumber: 'not a number',
    });
    const before = visibleProblems(check, false);
    expect(before.get('title')).toBeUndefined();
    expect(before.get('bankNoticeNumber')).toEqual({ code: 'invalidBankNumber' });

    expect(visibleProblems(check, true).get('title')).toEqual({ code: 'required' });
  });
});

describe('rules between fields', () => {
  it('asks for the currency of an amount, and the amount of a currency', () => {
    expect(problemsOf({ ...base(), estimatedValue: '1500000' }).get('currency')).toEqual({
      code: 'amountWithCurrency',
    });
    expect(problemsOf({ ...base(), currency: 'USD' }).get('estimatedValue')).toEqual({
      code: 'amountWithCurrency',
    });
    expect(checkDraft({ ...base(), estimatedValue: '1 500 000', currency: 'usd' }).ok).toBe(true);
  });

  it('asks for the deadline date of a deadline time or zone, reported with other problems', () => {
    const problems = problemsOf({
      ...base(),
      title: '',
      deadlineTime: '17:00',
      deadlineTimeZone: 'Asia/Tashkent',
    });
    expect(problems.get('deadlineDate')).toEqual({ code: 'deadlineNeedsDate' });
    expect(problems.get('title')).toEqual({ code: 'required' });
  });

  it('refuses a time zone the browser does not know and a clock that is not HH:MM', () => {
    const problems = problemsOf({
      ...base(),
      deadlineDate: '2026-10-15',
      deadlineTime: '25:00',
      deadlineTimeZone: 'Mars/Olympus',
    });
    expect(problems.get('deadlineTime')).toEqual({ code: 'invalidTime' });
    expect(problems.get('deadlineTimeZone')).toEqual({ code: 'invalidTimeZone' });
  });

  it('sends the funder name only with "other", so a hidden name never blocks saving', () => {
    const named = checkDraft({ ...base(), source: 'other', funderName: 'AIIB' });
    const bank = checkDraft({ ...base(), source: 'worldbank', funderName: 'AIIB' });
    expect(named.ok && named.body.funderName).toBe('AIIB');
    expect(bank.ok && bank.body.funderName).toBeNull();
  });

  it('checks the bank number against the chosen bank', () => {
    expect(
      problemsOf({ ...base(), source: 'ebrd', bankNoticeNumber: 'EBRD-12x' }).get(
        'bankNoticeNumber',
      ),
    ).toEqual({ code: 'invalidBankNumber' });
    const valid = checkDraft({ ...base(), source: 'adb', bankNoticeNumber: 'ADB-CSRN-120545' });
    expect(valid.ok && valid.body.bankNoticeNumber).toBe('ADB-CSRN-120545');
  });
});

describe('formats', () => {
  it('wants full http(s) addresses, readable numbers and a three-letter currency', () => {
    const problems = problemsOf({
      ...base(),
      contactWebUrl: 'www.example.org',
      estimatedValue: '1.5 million',
      currency: 'US',
      projectId: 'P 123',
    });
    expect(problems.get('contactWebUrl')).toEqual({ code: 'invalidUrl' });
    expect(problems.get('estimatedValue')).toEqual({ code: 'invalidNumber' });
    expect(problems.get('currency')).toEqual({ code: 'invalidCurrency' });
    expect(problems.get('projectId')).toEqual({ code: 'invalidId' });
  });
});

describe('repeatable rows', () => {
  it('places a row’s problems on that row’s fields', () => {
    const link = { ...newDocumentLink(), url: 'ftp://files.example.org/tor.pdf' };
    const item = { ...newCostItem(), label: 'Team leader fees', amount: 'a lot' };
    const position = { ...newPosition(), title: 'Team leader', count: '1.5' };
    const problems = problemsOf({
      ...base(),
      costCurrency: 'USD',
      documentLinks: [link],
      costItems: [item],
      positions: [position],
    });
    expect(problems.get(rowFieldKey(link.key, 'url'))).toEqual({ code: 'invalidUrl' });
    expect(problems.get(rowFieldKey(item.key, 'amount'))).toEqual({ code: 'invalidNumber' });
    expect(problems.get(rowFieldKey(position.key, 'count'))).toEqual({ code: 'wholeNumber' });
  });

  it('asks for the currency of a cost estimate and the label of a cost item', () => {
    const item = { ...newCostItem(), amount: '1200' };
    const problems = problemsOf({ ...base(), costItems: [item] });
    expect(problems.get('opportunity.costEstimate.currency')).toEqual({ code: 'required' });
    expect(problems.get(rowFieldKey(item.key, 'label'))).toEqual({ code: 'required' });
  });

  it('keeps percentages at 100 or below', () => {
    const problems = problemsOf({
      ...base(),
      personnelWeights: [
        {
          key: 'weight-row',
          origin: 'national',
          aspect: 'project_experience',
          label: 'Specific experience',
          weightPercent: '120',
        },
      ],
    });
    expect(problems.get(rowFieldKey('weight-row', 'weightPercent'))).toEqual({
      code: 'tooLarge',
      max: 100,
    });
  });
});
