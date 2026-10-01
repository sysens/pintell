import { describe, expect, it } from 'vitest';

import {
  emptyDraft,
  newEducation,
  newExperience,
  newLanguage,
  newMembership,
  type ExperienceDraft,
  type ExpertDraft,
} from './draft';
import { checkDraft, visibleProblems, type DraftProblems } from './validate';

const acme = { id: 'acme', name: 'Acme' };
const english = { id: 'en', name: 'English' };

const base = (): ExpertDraft => ({ ...emptyDraft('cat-1'), fullName: 'Ann Lee' });

function experience(startDate: string, endDate: string): ExperienceDraft {
  return { ...newExperience(), company: acme, startDate, endDate };
}

function problemsOf(draft: ExpertDraft): DraftProblems {
  const check = checkDraft(draft);
  if (check.ok) {
    throw new Error('Expected the draft to have problems.');
  }
  return check.problems;
}

describe('experience date order', () => {
  it('flags an end date before the start date on that row’s end date', () => {
    const late = experience('2021-03-01', '2020-12-31');
    const fine = experience('2018-01-01', '2019-01-01');
    const problems = problemsOf({ ...base(), experiences: [fine, late] });

    expect(problems.rows.get(late.key)?.fields.endDate).toEqual({ code: 'dateOrder' });
    expect(problems.rows.has(fine.key)).toBe(false);
  });

  it('accepts equal start and end dates', () => {
    expect(
      checkDraft({ ...base(), experiences: [experience('2020-05-01', '2020-05-01')] }).ok,
    ).toBe(true);
  });

  it('accepts an open-ended engagement and a row with only an end date', () => {
    const draft = {
      ...base(),
      experiences: [experience('2020-05-01', ''), experience('', '2020-05-01')],
    };
    expect(checkDraft(draft).ok).toBe(true);
  });

  it('checks education and membership rows the same way', () => {
    const study = {
      ...newEducation(),
      fieldOfStudy: 'Law',
      startDate: '2010-09-01',
      endDate: '2009-06-30',
    };
    const member = {
      ...newMembership(),
      organization: acme,
      startDate: '2015-01-01',
      endDate: '2014-01-01',
    };
    const problems = problemsOf({ ...base(), educations: [study], organizations: [member] });

    expect(problems.rows.get(study.key)?.fields.endDate).toEqual({ code: 'dateOrder' });
    expect(problems.rows.get(member.key)?.fields.endDate).toEqual({ code: 'dateOrder' });
  });

  it('shows a date order mistake at once, and other problems after a save attempt', () => {
    const late = experience('2021-03-01', '2020-12-31');
    const check = checkDraft({ ...base(), fullName: '', experiences: [late] });

    const before = visibleProblems(check, false);
    expect(before.rows.get(late.key)?.fields.endDate).toEqual({ code: 'dateOrder' });
    expect(before.fields.fullName).toBeUndefined();

    const after = visibleProblems(check, true);
    expect(after.fields.fullName).toEqual({ code: 'required' });
  });
});

describe('row and field rules', () => {
  it('reports an experience with no company, job title or description as incomplete', () => {
    const vague = { ...newExperience(), startDate: '2020-01-01' };
    expect(problemsOf({ ...base(), experiences: [vague] }).rows.get(vague.key)?.row).toEqual({
      code: 'incompleteExperience',
    });
  });

  it('reports a language listed twice on the second row, and a level without a language', () => {
    const first = { ...newLanguage(), language: english };
    const again = { ...newLanguage(), language: english, level: 'B2' as const };
    const unnamed = { ...newLanguage(), level: 'A1' as const };
    const problems = problemsOf({ ...base(), languages: [first, again, unnamed] });

    expect(problems.rows.has(first.key)).toBe(false);
    expect(problems.rows.get(again.key)?.fields.languageId).toEqual({ code: 'duplicateLanguage' });
    expect(problems.rows.get(unnamed.key)?.fields.languageId).toEqual({ code: 'required' });
  });

  it('requires a name and a category and wants a full http(s) LinkedIn address', () => {
    const problems = problemsOf({
      ...emptyDraft(null),
      fullName: '   ',
      linkedinUrl: 'linkedin.com/in/ann-lee',
    });
    expect(problems.fields.fullName).toEqual({ code: 'required' });
    expect(problems.fields.categoryId).toEqual({ code: 'required' });
    expect(problems.fields.linkedinUrl).toEqual({ code: 'invalidUrl' });
  });

  it('reports text over the contract limit with the limit', () => {
    const problems = problemsOf({ ...base(), briefInfo: 'x'.repeat(501) });
    expect(problems.fields.briefInfo).toEqual({ code: 'tooLong', max: 500 });
  });
});
