import { describe, expect, it } from 'vitest';

import { aiibDate, aiibNoticeType, aiibOpportunityKind } from './fields.js';
import type { AiibRow } from './listing-parser.js';

const ROW: AiibRow = {
  id: '',
  cd: '',
  mb: '',
  pj: '',
  ds: '',
  cr: '',
  sd: '',
  pc: '',
  st: '',
  ct: 'Notices',
  tp: '',
  dc: '',
};

describe('aiibDate', () => {
  it('reads every hand-typed date shape the register uses', () => {
    expect(aiibDate('Sep 28, 2026')).toBe('2026-09-28');
    expect(aiibDate('July 12, 2024')).toBe('2024-07-12');
    expect(aiibDate('July 13,2026')).toBe('2026-07-13');
    expect(aiibDate('June19,2026')).toBe('2026-06-19');
    expect(aiibDate('Aug. 1, 2025')).toBe('2025-08-01');
    expect(aiibDate('Sept. 30, 2024')).toBe('2024-09-30');
  });

  it('reads nothing into a placeholder or a misspelt month', () => {
    expect(aiibDate('N/A as of now')).toBeNull();
    expect(aiibDate('Jully 1, 2025')).toBeNull();
    expect(aiibDate('Feb 30, 2026')).toBeNull();
  });
});

describe('aiibNoticeType', () => {
  const type = (tp: string, ct = 'Notices') => aiibNoticeType({ ...ROW, tp, ct });

  it('maps what a vendor can answer onto the shared wording', () => {
    expect(type('Request for Expressions of Interest')).toBe('Request for Expression of Interest');
    expect(type('Request of Expression of Interest')).toBe('Request for Expression of Interest');
    expect(type('Specific Procurement Notice')).toBe('Invitation for Bids');
    expect(type('Invitation for Tenders')).toBe('Invitation for Bids');
    expect(type('Invitation For Pre-Qualification')).toBe('Invitation for Bids');
  });

  it('keeps a revision under its own label so the notice is not listed twice', () => {
    expect(type('Addenda to Request for Expressions of Interest')).toBe(
      'Addenda to Request for Expressions of Interest',
    );
    expect(type('Extension for the Submission of Tenders')).toBe(
      'Extension for the Submission of Tenders',
    );
    expect(type('Corrigendum to Tender Documents')).toBe('Corrigendum to Tender Documents');
  });

  it('files contract awards under the award wording, and nothing else', () => {
    expect(type('Contract Award Notice', 'Contract Awards')).toBe('Contract Award');
    expect(type('Contract Notice (Rejection of All Tenders)', 'Contract Awards')).toBe(
      'Contract Notice (Rejection of All Tenders)',
    );
  });
});

describe('aiibOpportunityKind', () => {
  it('forecasts plans and general notices but not their revisions', () => {
    expect(aiibOpportunityKind({ ...ROW, tp: 'Updated General Procurement Notice' })).toBe(
      'upcoming',
    );
    expect(aiibOpportunityKind({ ...ROW, tp: 'Early Market Engagement Notice' })).toBe('upcoming');
    expect(aiibOpportunityKind({ ...ROW, tp: 'Specific Procurement Notice' })).toBe('current');
  });
});
