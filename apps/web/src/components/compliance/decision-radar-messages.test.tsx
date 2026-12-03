import type { DecisionCard as Decision } from '@pintell/contracts';
import { render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { describe, expect, it, vi } from 'vitest';

import { clientMessages } from '@/components/member/client-messages';
import { COMPLIANCE_PAGE_MESSAGES } from '@/lib/compliance/page-messages';
import { SAMPLE_FACTS } from '@/testing/radar-fixtures';

import { DecisionCard } from './decision-card';

vi.mock('@/i18n/navigation', () => import('@/testing/navigation-mock'));

/** A disbursement lag: its sentence needs the radar's "million" from `webTenders.radar`. */
const DECISION: Decision = {
  gates: [],
  gateCriteria: { satisfied: 0, failed: 0, unknown: 0, total: 0 },
  minimum: { satisfied: 0, failed: 0, unknown: 0, total: 0 },
  graded: { satisfied: 0, failed: 0, unknown: 0, total: 0 },
  recommendation: 'complete_profile',
  gaps: [],
  needsEvidence: [],
  needsClarification: [],
  tenderRules: null,
  radar: {
    state: 'ready',
    computedAt: '2026-12-03T10:40:00.000Z',
    signals: [
      {
        code: 'disbursement_lag',
        scope: 'project',
        severity: 'high',
        finding: {
          kind: 'disbursement_lag',
          severity: 'high',
          confidence: 'verified',
          facts: SAMPLE_FACTS.disbursement_lag,
        },
        findings: 1,
      },
    ],
    minorSignals: 0,
    notChecked: 0,
    holdsSubmit: false,
  },
};

describe('the decision card with the compliance page’s own messages', () => {
  it.each(['en', 'uz', 'ru'] as const)(
    'fills every radar sentence in %s, with no message key left raw',
    (locale) => {
      const messages = clientMessages(
        locale,
        COMPLIANCE_PAGE_MESSAGES.namespaces,
        COMPLIANCE_PAGE_MESSAGES.parts,
      );
      const { container } = render(
        <NextIntlClientProvider locale={locale} messages={messages} timeZone="UTC">
          <DecisionCard decision={DECISION} groups={[]} radarHref="/tenders/OP00484909#radar" />
        </NextIntlClientProvider>,
      );
      expect(container.textContent).not.toMatch(/webTenders\.|webCompliance\.|enums\./u);
      expect(screen.getAllByRole('listitem').length).toBeGreaterThan(0);
      expect(container.textContent).toContain('IDA-65550');
    },
  );

  it('ships only the radar part of webTenders', () => {
    const messages = clientMessages(
      'en',
      COMPLIANCE_PAGE_MESSAGES.namespaces,
      COMPLIANCE_PAGE_MESSAGES.parts,
    );
    const webTenders = messages.webTenders;
    expect(typeof webTenders === 'object' && Object.keys(webTenders)).toEqual(['radar']);
  });
});
