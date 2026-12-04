import { describe, expect, it } from 'vitest';

import { READY_RADAR, TODAY } from '@/testing/radar-response';

import { highlightParts, radarView } from './radar-view';

describe('radarView', () => {
  it('leaves the block out where the radar does not cover the notice', () => {
    expect(radarView(null, TODAY)).toBeNull();
    expect(radarView({ state: 'unsupported' }, TODAY)).toBeNull();
    expect(radarView({ state: 'pending' }, TODAY)).toEqual({ state: 'pending' });
  });

  it('groups by scope, worst first, and keeps a check that could not run apart from a clean one', () => {
    const view = radarView(READY_RADAR, TODAY);
    if (view?.state !== 'ready') {
      throw new Error('expected a ready radar');
    }
    expect(view.groups.map((group) => group.scope)).toEqual(['notice', 'project']);
    const notice = view.groups[0];
    expect(notice?.signals.map((result) => result.code)).toEqual([
      'submission_period',
      'webmail_contact',
    ]);
    expect(notice?.clear.map((result) => result.code)).toEqual(['deadline_text']);
    expect(view.groups[1]?.notChecked.map((result) => result.code)).toEqual(['team_lead_change']);
    expect(view.counts).toEqual({ high: 1, medium: 1, low: 0, info: 0 });
  });

  it('drops checks that do not apply: no award yet is not a gap in coverage', () => {
    const view = radarView(READY_RADAR, TODAY);
    expect(view?.state === 'ready' && view.groups.some((group) => group.scope === 'award')).toBe(
      false,
    );
  });
});

describe('highlightParts', () => {
  it('marks every occurrence and merges overlapping highlights', () => {
    expect(highlightParts('Ref UZ-1 and UZ-1 again', ['UZ-1'])).toEqual([
      { text: 'Ref ', marked: false },
      { text: 'UZ-1', marked: true },
      { text: ' and ', marked: false },
      { text: 'UZ-1', marked: true },
      { text: ' again', marked: false },
    ]);
    expect(highlightParts('abcdef', ['bcd', 'cde'])).toEqual([
      { text: 'a', marked: false },
      { text: 'bcde', marked: true },
      { text: 'f', marked: false },
    ]);
  });

  it('marks nothing for a highlight not in the quote', () => {
    expect(highlightParts('quote', ['missing', ''])).toEqual([{ text: 'quote', marked: false }]);
  });
});
