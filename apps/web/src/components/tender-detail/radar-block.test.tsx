import { RADAR_CODES, RADAR_FINDING_KINDS, type RadarResult } from '@pintell/contracts';
import { getMessages, LOCALES } from '@pintell/i18n';
import { render, screen, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { describe, expect, it } from 'vitest';

import { radarView } from '@/lib/tenders/radar-view';
import { SAMPLE_CHECKED } from '@/testing/radar-checked';
import { SAMPLE_FACTS } from '@/testing/radar-fixtures';
import { READY_RADAR, TODAY } from '@/testing/radar-response';
import { renderWithIntl } from '@/testing/render';

import { RadarBlock } from './radar-block';
import { RadarSignalRow } from './radar-signal-row';

function ready() {
  const view = radarView(READY_RADAR, TODAY);
  if (view === null) {
    throw new Error('expected a radar');
  }
  return view;
}

describe('RadarBlock', () => {
  it('lists each signal as a row with its level, its check and the published facts', () => {
    renderWithIntl(<RadarBlock tenderId="OP00438519" view={ready()} viewer="member" />);
    const row = screen.getByRole('heading', { name: 'Submission period' }).closest('li');
    expect(row).not.toBeNull();
    const cells = within(row as HTMLElement);
    expect(cells.getByText('High')).toBeTruthy();
    expect(cells.getByText(/4 business days against a minimum of 10/)).toBeTruthy();
    expect(cells.getByText('Bank rule')).toBeTruthy();
  });

  it('quotes the source with the decisive words marked and a link to the notice', () => {
    const { container } = renderWithIntl(
      <RadarBlock tenderId="OP00438519" view={ready()} viewer="member" />,
    );
    const marks = [...container.querySelectorAll('mark')].map((mark) => mark.textContent);
    expect(marks).toContain('kred.piu@gmail.com');
    const links = screen.getAllByRole('link', { name: 'Open the source' });
    expect(links[0]?.getAttribute('href')).toContain('OP00463901');
    expect(links[0]?.getAttribute('rel')).toBe('noopener noreferrer');
  });

  it('offers the radar as an Excel download beside its levels', () => {
    renderWithIntl(<RadarBlock tenderId="OP00438519" view={ready()} viewer="member" />);
    const link = screen.getByRole('link', { name: 'Download the report (Excel)' });
    expect(link.getAttribute('href')).toBe('/en/tenders/OP00438519/radar-report');
    expect(link.hasAttribute('download')).toBe(true);
  });

  it('folds clear checks and checks that could not run, each with why', () => {
    renderWithIntl(<RadarBlock tenderId="OP00438519" view={ready()} viewer="member" />);
    expect(screen.getByText('1 check found nothing')).toBeTruthy();
    expect(screen.getByText('1 check could not run')).toBeTruthy();
    expect(screen.getByText(/Too few reports to compare team leaders/)).toBeTruthy();
    expect(
      screen.getByText(/The text and the deadline field agree: 10 September 2026/),
    ).toBeTruthy();
  });

  it('gives each signal what to do, why it has its level and the Bank rule it measures against', () => {
    const { container } = renderWithIntl(
      <RadarBlock tenderId="OP00438519" view={ready()} viewer="member" />,
    );
    const rowOf = (code: string) => {
      const element = container.querySelector<HTMLElement>(`[data-radar="${code}"]`);
      if (element === null) {
        throw new Error(`expected the ${code} row`);
      }
      return within(element);
    };
    const row = rowOf('webmail_contact');
    expect(row.getByText(/never send a bid or a payment to an address/)).toBeTruthy();
    expect(row.getByText(/Ask the buyer: Is the free webmail address/)).toBeTruthy();
    expect(row.getByText('Why Medium')).toBeTruthy();
    expect(row.queryByText(/^Bank rule:/)).toBeNull();
    const period = rowOf('submission_period');
    expect(period.getByText(/high at 5 business days or fewer/)).toBeTruthy();
    expect(period.getByText('Bank rule: Annex XII, para 7.1 e.')).toBeTruthy();
    expect(period.getByText('normally no less than 10 Business Days').tagName).toBe('MARK');
    const pdf = period.getByRole('link', { name: 'Open the Regulations (PDF)' });
    expect(pdf.getAttribute('href')).toContain('regulations.pdf');
    expect(period.queryByText(/paragraph numbers may differ/)).toBeNull();
  });

  it('warns that paragraph numbers may differ when the notice cites an older edition', () => {
    const period = READY_RADAR.results.find((result) => result.code === 'submission_period');
    if (period === undefined) {
      throw new Error('expected the period signal');
    }
    renderWithIntl(
      <ul>
        <RadarSignalRow result={{ ...period, checked: { citedEdition: 6 } }} />
      </ul>,
    );
    expect(screen.getByText(/cites edition 6 of the Regulations/)).toBeTruthy();
  });

  it('dates the Inspection Panel register and marks a source older than the radar allows', () => {
    const view = radarView(
      {
        ...READY_RADAR,
        sources: { ...READY_RADAR.sources, panelFetchedAt: '2026-11-30T05:00:00Z' },
      },
      '2026-12-20',
    );
    if (view?.state !== 'ready') {
      throw new Error('expected a radar');
    }
    renderWithIntl(<RadarBlock tenderId="OP00438519" view={view} viewer="member" />);
    const stale = screen.getByText(/Debarment lists \(IDB and World Bank\) of 30 November 2026/);
    expect(stale.textContent).toContain('the older list’s date: out of date');
    expect(stale.textContent).toContain('older than 14 days');
    expect(
      screen.getByText(/Inspection Panel register of 30 November 2026: out of date/),
    ).toBeTruthy();
    renderWithIntl(<RadarBlock tenderId="OP00438519" view={ready()} viewer="member" />);
    expect(screen.getAllByText(/out of date/)).toHaveLength(2);
  });

  it('gives a clear sanction check the country’s listings only when the country is known', () => {
    const clear = (code: 'sanctioned_participant' | 'sanctioned_participants'): RadarResult => ({
      code,
      scope: code === 'sanctioned_participant' ? 'award' : 'buyer',
      basis: 'rule',
      outcome: 'clear',
      severity: null,
      reason: null,
      checked: SAMPLE_CHECKED[code],
      findings: [],
    });
    const view = radarView(
      {
        ...READY_RADAR,
        results: [clear('sanctioned_participant'), clear('sanctioned_participants')],
      },
      TODAY,
    );
    if (view === null) {
      throw new Error('expected a radar');
    }
    renderWithIntl(<RadarBlock tenderId="OP00438519" view={view} viewer="member" />);
    expect(
      screen.getByText(/no name matched\. Listings from the notice’s country: 23\./),
    ).toBeTruthy();
    expect(screen.getByText(/past awards checked \(31\); no name matched\.$/)).toBeTruthy();
  });

  it('lists what the radar does not check, with where to check it', () => {
    renderWithIntl(<RadarBlock tenderId="OP00438519" view={ready()} viewer="member" />);
    expect(screen.getByText('What the radar does not check')).toBeTruthy();
    expect(screen.getByText('Contract amendments')).toBeTruthy();
    expect(screen.getByText(/EBRD’s ineligible entities page/)).toBeTruthy();
  });

  it('says the buyer and project checks are missing while the project radar is pending', () => {
    const view = radarView({ ...READY_RADAR, projectPending: true }, TODAY);
    if (view === null) {
      throw new Error('expected a radar');
    }
    renderWithIntl(<RadarBlock tenderId="OP00438519" view={view} viewer="member" />);
    expect(
      screen.getByText(/project’s health are not checked under the current rules/),
    ).toBeTruthy();
    const { unmount } = renderWithIntl(
      <RadarBlock tenderId="OP00438519" view={ready()} viewer="member" />,
    );
    expect(screen.getAllByText(/project’s health are not checked/)).toHaveLength(1);
    unmount();
  });

  it('says when the radar has not run yet, and shows nothing to a visitor', () => {
    renderWithIntl(
      <RadarBlock tenderId="OP00438519" view={{ state: 'pending' }} viewer="member" />,
    );
    expect(screen.getByText(/has not run on this notice yet/)).toBeTruthy();
    const { container } = renderWithIntl(
      <RadarBlock tenderId="OP00438519" view={ready()} viewer="visitor" />,
    );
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

  it.each(LOCALES)(
    'says what every clear check read, and why every level, in %s without a missing value',
    (locale) => {
      const errors: string[] = [];
      const clear = RADAR_CODES.map((code): RadarResult => ({
        ...result,
        code,
        outcome: 'clear',
        severity: null,
        checked: SAMPLE_CHECKED[code],
      }));
      const view = radarView({ ...READY_RADAR, results: clear }, TODAY);
      const signals = RADAR_CODES.map((code) => ({ ...result, code, findings: [] }));
      const { container } = render(
        <NextIntlClientProvider
          locale={locale}
          messages={getMessages(locale)}
          timeZone="UTC"
          onError={(error) => errors.push(error.message)}
        >
          {view === null ? null : <RadarBlock tenderId="OP00438519" view={view} viewer="member" />}
          <ul>
            {signals.map((signal) => (
              <RadarSignalRow key={signal.code} result={signal} />
            ))}
          </ul>
        </NextIntlClientProvider>,
      );
      expect(container.textContent).not.toContain('{');
      expect(errors).toEqual([]);
    },
  );
});
