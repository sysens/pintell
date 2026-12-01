import type { AssessedRequirement, Assessment, DecisionCard as Decision } from '@pintell/contracts';
import { fireEvent, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { renderWithIntl } from '@/testing/render';

import { DecisionCard } from './decision-card';

vi.mock('@/i18n/navigation', () => import('@/testing/navigation-mock'));

function requirement(id: string, en: string): AssessedRequirement {
  return {
    id,
    key: 'annual_turnover_avg',
    labels: { uz: en, en, ru: en },
    description: `${en}.`,
    expression: {
      kind: 'scalar',
      key: 'annual_turnover_avg',
      op: '>=',
      value: { amount: 5_000_000, currency: 'usd' },
    },
    importance: 'high',
    isMandatory: true,
    appliesTo: 'single',
    layer: 'L2',
    grounding: 'verified',
    evidenceQuote: `${en} as the notice states it.`,
    sourceDocumentId: null,
    section: 'notice',
    confidence: 0.9,
    reviewStatus: 'not_required',
    isPrivate: false,
    verdict: 'failed',
    engineVerdict: 'failed',
    decidedBy: 'engine',
    declaration: null,
    conflict: false,
    standing: 'counted',
    notApplicableReason: null,
    unknownReason: null,
    missing: [],
    trace: { label: en, verdict: 'failed', detail: '', unknownReason: null, children: [] },
  };
}

const GROUPS: Assessment['groups'] = [
  {
    group: 'financial',
    requirements: [requirement('req-turnover', 'Annual turnover of USD 5 million')],
  },
  {
    group: 'experience',
    requirements: [
      requirement('req-lead', 'Water project as lead, consulting budget of USD 5 million'),
      requirement('req-pm', 'Project management experience in water'),
    ],
  },
];

/** The Bukhara example of M3 §4: one minimum met of four, the JV rule left open. */
const DECISION: Decision = {
  gates: [
    {
      kind: 'deadline',
      verdict: 'satisfied',
      reason: 'open',
      detail: '2026-11-20T11:00:00.000Z',
    },
    { kind: 'eligibility', verdict: 'satisfied', reason: 'member_country', detail: 'UZ' },
    { kind: 'registration', verdict: 'unknown', reason: 'registration_stale', detail: 'ADB_CMS' },
    { kind: 'language', verdict: 'satisfied', reason: 'language_held', detail: 'en, ru' },
    { kind: 'debarment', verdict: 'satisfied', reason: 'declared_clear', detail: null },
    { kind: 'jv_rules', verdict: 'unknown', reason: 'jv_rule_unclear', detail: 'each_member' },
  ],
  gateCriteria: { satisfied: 1, failed: 0, unknown: 0, total: 1 },
  minimum: { satisfied: 1, failed: 2, unknown: 1, total: 4 },
  graded: { satisfied: 0, failed: 0, unknown: 0, total: 0 },
  recommendation: 'consider_jv',
  gaps: ['req-turnover', 'req-lead'],
  needsEvidence: ['req-pm'],
  needsClarification: [],
  tenderRules: {
    selectionMethod: 'QCBS',
    submissionLanguages: ['en'],
    jvAllowed: true,
    jvEvaluation: null,
    subconsultantExperienceCounted: null,
    oneEoiPerFirm: true,
    keyExpertsEvaluatedAtShortlist: false,
    ambiguityFlags: ['jv_application_unclear'],
    evidenceQuotes: ['All members of an association will be evaluated separately.'],
  },
};

function renderCard(decision: Decision = DECISION) {
  return renderWithIntl(
    <DecisionCard decision={decision} groups={GROUPS} radarHref="/tenders/OP00001/x#radar" />,
  );
}

describe('DecisionCard', () => {
  it('leads with the advice and the minimum coverage, never a chance of winning', () => {
    renderCard();
    expect(screen.getByText('Do not submit alone: consider a joint venture')).toBeTruthy();
    expect(screen.getByText(/You miss a minimum criterion on your own/)).toBeTruthy();
    expect(screen.getByText('Minimum criteria: 1 of 4 met')).toBeTruthy();
    expect(screen.getByText(/No chance of winning is shown/)).toBeTruthy();
    expect(screen.queryByText(/%/)).toBeNull();
  });

  it('states each gate with its verdict and the fact it rests on, in words', () => {
    renderCard();
    const gates = screen.getByRole('region', { name: 'Gates' });
    expect(within(gates).getAllByRole('listitem')).toHaveLength(6);
    expect(within(gates).getByText('4 met · 0 not met · 2 open')).toBeTruthy();
    expect(within(gates).getByText('Open until 20 November 2026.')).toBeTruthy();
    expect(
      within(gates).getByText(
        'Uzbekistan is a member country of the bank, so your firm is eligible.',
      ),
    ).toBeTruthy();
    expect(
      within(gates).getByText(
        'ADB Consultant Management System (CMS): the registration was last checked over a month ago; confirm it is still active.',
      ),
    ).toBeTruthy();
    expect(
      within(gates).getByText('Your firm works in a submission language (English, Russian).'),
    ).toBeTruthy();
    expect(within(gates).getAllByText('Not established yet')).toHaveLength(2);
  });

  it('calls a close sanctions name a possible match for review, never a debarment', () => {
    renderCard({
      ...DECISION,
      gates: [
        { kind: 'debarment', verdict: 'unknown', reason: 'possible_sanction_match', detail: null },
      ],
    });
    const gates = screen.getByRole('region', { name: 'Gates' });
    expect(within(gates).getByText('Not established yet')).toBeTruthy();
    expect(within(gates).getByText(/only a possible match, not a finding/)).toBeTruthy();
    expect(within(gates).queryByText(/is debarred/)).toBeNull();
  });

  it('counts each tier as met out of stated, with the rest split', () => {
    renderCard();
    const coverage = screen.getByRole('region', { name: 'Coverage' });
    expect(within(coverage).getByText('1 of 4 met')).toBeTruthy();
    expect(within(coverage).getByText('2 not met · 1 open')).toBeTruthy();
    expect(within(coverage).getByText('none read')).toBeTruthy();
  });

  it('lists gaps and missing evidence as links to their requirement cards', () => {
    renderCard();
    const gaps = screen.getByRole('region', { name: 'Gaps (2)' });
    const link = within(gaps).getByRole('link', { name: 'Annual turnover of USD 5 million' });
    expect(link.getAttribute('href')).toBe('#requirement-req-turnover');
    const evidence = screen.getByRole('region', { name: 'Add evidence (1)' });
    expect(
      within(evidence).getByRole('link', { name: 'Project management experience in water' }),
    ).toBeTruthy();
    expect(screen.queryByRole('region', { name: /Ask the client/ })).toBeNull();
  });

  it('says how many listed requirements it cannot name', () => {
    renderCard({ ...DECISION, gaps: ['req-turnover', 'req-gone'] });
    const gaps = screen.getByRole('region', { name: 'Gaps (2)' });
    expect(within(gaps).getAllByRole('link')).toHaveLength(1);
    expect(within(gaps).getByText('Not shown on this page: 1')).toBeTruthy();
  });

  it('shows only the tender rules stated, with the wording on request', () => {
    renderCard();
    const rules = screen.getByRole('region', { name: 'Tender rules' });
    expect(within(rules).getByText('QCBS')).toBeTruthy();
    expect(within(rules).getByText('English')).toBeTruthy();
    expect(within(rules).getByText('One EOI per firm')).toBeTruthy();
    expect(within(rules).getByText('No')).toBeTruthy();
    expect(within(rules).queryByText('Subconsultants’ experience counted')).toBeNull();
    expect(within(rules).queryByText('How a joint venture is evaluated')).toBeNull();
    expect(
      within(rules).getByText('Per member or combined for a joint venture unclear'),
    ).toBeTruthy();
    const quote = within(rules).getByText(DECISION.tenderRules?.evidenceQuotes[0] ?? '');
    expect(quote.closest('ul')?.hidden).toBe(true);
    fireEvent.click(within(rules).getByRole('button', { name: 'Show the tender’s wording (1)' }));
    expect(quote.closest('ul')?.hidden).toBe(false);
  });

  it('hides the rules block when the tender states no rule', () => {
    const { unmount } = renderCard({ ...DECISION, tenderRules: null });
    expect(screen.queryByRole('region', { name: 'Tender rules' })).toBeNull();
    unmount();
    renderCard({
      ...DECISION,
      tenderRules: {
        selectionMethod: null,
        submissionLanguages: [],
        jvAllowed: null,
        jvEvaluation: null,
        subconsultantExperienceCounted: null,
        oneEoiPerFirm: null,
        keyExpertsEvaluatedAtShortlist: null,
        ambiguityFlags: [],
        evidenceQuotes: [],
      },
    });
    expect(screen.queryByRole('region', { name: 'Tender rules' })).toBeNull();
  });

  it('leaves out the minimum line when the tender states no minimum', () => {
    renderCard({
      ...DECISION,
      recommendation: 'submit',
      minimum: { satisfied: 0, failed: 0, unknown: 0, total: 0 },
      gaps: [],
      needsEvidence: [],
    });
    expect(screen.getByText('Submit an EOI')).toBeTruthy();
    expect(screen.queryByText(/Minimum criteria: /)).toBeNull();
    expect(screen.queryByRole('region', { name: /Gaps/ })).toBeNull();
  });
});
