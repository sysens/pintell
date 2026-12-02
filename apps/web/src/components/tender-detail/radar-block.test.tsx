import { RADAR_FINDING_KINDS, type RadarResult } from '@pintell/contracts';
import { getMessages, LOCALES } from '@pintell/i18n';
import { render, screen, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { describe, expect, it } from 'vitest';

import { radarView } from '@/lib/tenders/radar-view';
import { SAMPLE_FACTS } from '@/testing/radar-fixtures';
import { READY_RADAR } from '@/testing/radar-response';
import { renderWithIntl } from '@/testing/render';

import { RadarBlock } from './radar-block';
import { RadarSignalRow } from './radar-signal-row';

function ready() {
  const view = radarView(READY_RADAR);
  if (view === null) {
    throw new Error('expected a radar');
  }
  return view;
}

describe('RadarBlock', () => {
  it('lists each signal as a row with its level, its check and the published facts', () => {
    renderWithIntl(<RadarBlock view={ready()} viewer="member" />);
    const row = screen.getByRole('heading', { name: 'Submission period' }).closest('li');
    expect(row).not.toBeNull();
    const cells = within(row as HTMLElement);
    expect(cells.getByText('High')).toBeTruthy();
    expect(cells.getByText(/4 business days against a minimum of 10/)).toBeTruthy();
    expect(cells.getByText('Bank rule')).toBeTruthy();
  });

  it('quotes the source with the decisive words marked and a link to the notice', () => {
    const { container } = renderWithIntl(<RadarBlock view={ready()} viewer="member" />);
    const marks = [...container.querySelectorAll('mark')].map((mark) => mark.textContent);
    expect(marks).toContain('kred.piu@gmail.com');
    const links = screen.getAllByRole('link', { name: 'Open the source' });
    expect(links[0]?.getAttribute('href')).toContain('OP00463901');
    expect(links[0]?.getAttribute('rel')).toBe('noopener noreferrer');
  });

  it('folds clear checks and checks that could not run, each with why', () => {
    renderWithIntl(<RadarBlock view={ready()} viewer="member" />);
    expect(screen.getByText('1 check found nothing')).toBeTruthy();
    expect(screen.getByText('1 check could not run')).toBeTruthy();
    expect(screen.getByText(/Too few reports to compare team leaders/)).toBeTruthy();
  });

  it('says the buyer and project checks are missing while the project radar is pending', () => {
    const view = radarView({ ...READY_RADAR, projectPending: true });
    if (view === null) {
      throw new Error('expected a radar');
    }
    renderWithIntl(<RadarBlock view={view} viewer="member" />);
    expect(
      screen.getByText(/project’s health are not checked under the current rules/),
    ).toBeTruthy();
    const { unmount } = renderWithIntl(<RadarBlock view={ready()} viewer="member" />);
    expect(screen.getAllByText(/project’s health are not checked/)).toHaveLength(1);
    unmount();
  });

  it('says when the radar has not run yet, and shows nothing to a visitor', () => {
    renderWithIntl(<RadarBlock view={{ state: 'pending' }} viewer="member" />);
    expect(screen.getByText(/has not run on this notice yet/)).toBeTruthy();
    const { container } = renderWithIntl(<RadarBlock view={ready()} viewer="visitor" />);
    expect(container.innerHTML).toBe('');
  });
});

describe('finding messages', () => {
  const result: RadarResult = {
    code: 'award_anomalies',
    scope: 'buyer',
    basis: 'fact',
    outcome: 'signal',
    severity: 'medium',
    reason: null,
    checked: {},
    findings: [],
  };

  it.each(LOCALES)('fills every finding kind in %s without a missing value', (locale) => {
    const errors: string[] = [];
    for (const kind of RADAR_FINDING_KINDS) {
      const finding = {
        kind,
        severity: 'medium' as const,
        confidence: 'verified' as const,
        facts: SAMPLE_FACTS[kind],
        evidence: [],
      };
      const { unmount, container } = render(
        <NextIntlClientProvider
          locale={locale}
          messages={getMessages(locale)}
          timeZone="UTC"
          onError={(error) => errors.push(`${kind}: ${error.message}`)}
        >
          <ul>
            <RadarSignalRow result={{ ...result, findings: [finding] }} />
          </ul>
        </NextIntlClientProvider>,
      );
      expect(container.textContent, kind).not.toContain('{');
      unmount();
    }
    expect(errors).toEqual([]);
  });
});
