import type { RadarEvidence, RadarFinding, RadarResult, RadarSeverity } from '@pintell/contracts';

import { daysBetween, monthsBetween, printedDate } from './dates.js';
import { evidence } from './evidence.js';
import type { RadarInput } from './inputs.js';
import { PROBLEM_RANK, ratingRank, type IsrLoan, type IsrReport } from './isr-types.js';
import { clear, finding, notApplicable, notChecked, signal } from './types.js';

function isrProof(
  report: IsrReport,
  quote: string,
  page: number | null,
  highlights: readonly (string | null)[],
): RadarEvidence {
  const url =
    report.url === null ? null : page === null ? report.url : `${report.url}#page=${String(page)}`;
  return evidence('isr', quote, {
    highlights,
    url,
    page,
    locator:
      `ISR ${report.sequence === null ? '' : `Seq ${String(report.sequence)}`} ${report.archivedOn ?? ''}`.trim(),
  });
}

type Code = Parameters<typeof notChecked>[0];

function latest(input: RadarInput, code: Code): IsrReport | RadarResult {
  if (input.project === null) {
    return notApplicable(code, 'no_project');
  }
  return input.isrReports?.[0] ?? notChecked(code, 'no_isr');
}

const isResult = (value: IsrReport | RadarResult): value is RadarResult => 'outcome' in value;

/** A line still paying out: closed and fully disbursed lines say nothing about new contracts. */
function live(loan: { readonly status: string }): boolean {
  return !/closed|fully disbursed/i.test(loan.status);
}

/**
 * PDO or implementation rating down since the previous ISR, or at
 * Moderately Unsatisfactory or below: what the Bank calls a problem project.
 */
export function isrRating(input: RadarInput): RadarResult {
  const code = 'isr_rating';
  const report = latest(input, code);
  if (isResult(report)) {
    return report;
  }
  const findings: RadarFinding[] = [];
  for (const [key, rating] of [
    ['pdo', report.pdo],
    ['implementation', report.implementation],
  ] as const) {
    if (rating === null) {
      continue;
    }
    const current = ratingRank(rating.current);
    const facts = {
      rating: key,
      previous: rating.previous,
      current: rating.current,
      sequence: report.sequence,
      archivedOn: report.archivedOn,
    };
    const proof = [isrProof(report, rating.quote, rating.page, [rating.previous, rating.current])];
    if (rating.previous !== null && current < ratingRank(rating.previous)) {
      findings.push(
        finding(
          'isr_rating_downgrade',
          current <= PROBLEM_RANK ? 'high' : 'medium',
          'verified',
          facts,
          proof,
        ),
      );
    } else if (current <= PROBLEM_RANK) {
      findings.push(finding('isr_rating_unsatisfactory', 'medium', 'verified', facts, proof));
    }
  }
  if (report.pdo === null && report.implementation === null) {
    return notChecked(code, 'no_ratings');
  }
  return findings.length === 0
    ? clear(code, { sequence: report.sequence, archivedOn: report.archivedOn })
    : signal(code, findings);
}

/** The amounts' currency when an older ISR prints one other than US$ (the web prints it). */
function inCurrency(loan: IsrLoan): { readonly currency?: string } {
  return loan.currency === undefined || loan.currency === 'USD' ? {} : { currency: loan.currency };
}

/** Lines too small to matter for a contract: a US$ 0.3m trust fund closing soon is not the project. */
function material(loan: IsrLoan, total: number): boolean {
  return loan.revised >= 1 && loan.revised >= total * 0.1;
}

/**
 * Low disbursement on a live line near its own closing date, and behind its
 * elapsed time. Each line has its own closing date: TenderRadar applied a
 * small trust fund's date to the whole project.
 */
export function disbursementLag(input: RadarInput): RadarResult {
  const code = 'disbursement_lag';
  const report = latest(input, code);
  if (isResult(report)) {
    return report;
  }
  if (report.loans.length === 0) {
    return notChecked(code, 'no_disbursement_table');
  }
  const total = report.loans.reduce((sum, loan) => sum + loan.revised, 0);
  const findings: RadarFinding[] = [];
  let undated = 0;
  for (const loan of report.loans.filter((item) => live(item) && material(item, total))) {
    const dates = report.loanDates.find((item) => item.id === loan.id);
    if (dates === undefined) {
      undated += 1;
      continue;
    }
    const monthsLeft = monthsBetween(input.today, dates.revisedClosing) ?? 0;
    const span = daysBetween(dates.effectiveness, dates.revisedClosing) ?? 0;
    const elapsed =
      span <= 0
        ? 1
        : Math.min(1, Math.max(0, (daysBetween(dates.effectiveness, input.today) ?? 0) / span));
    const behind = loan.percent / 100 < elapsed * 0.6;
    const severity: RadarSeverity | null =
      monthsLeft < 0 || !behind
        ? null
        : loan.percent < 50 && monthsLeft <= 18
          ? 'high'
          : loan.percent < 60 && monthsLeft <= 24
            ? 'medium'
            : null;
    if (severity !== null) {
      findings.push(
        finding(
          'disbursement_lag',
          severity,
          'verified',
          {
            loan: loan.id,
            percent: loan.percent,
            revised: loan.revised,
            ...inCurrency(loan),
            monthsLeft: Math.round(monthsLeft),
            elapsed: Math.round(elapsed * 100) / 100,
            closing: dates.revisedClosing,
          },
          [
            isrProof(report, loan.quote, loan.page, [loan.id, String(loan.percent)]),
            isrProof(report, dates.quote, dates.page, [printedDate(dates.revisedClosing)]),
          ],
        ),
      );
    }
  }
  return judged(code, findings, report.loans.length, undated);
}

/** A line whose key dates did not read was not judged: never clean on a guess. */
function judged(code: Code, findings: RadarFinding[], lines: number, undated: number) {
  const checked = { lines, undated };
  if (findings.length > 0) {
    return signal(code, findings, checked);
  }
  return undated > 0 ? notChecked(code, 'no_key_dates', checked) : clear(code, checked);
}

/**
 * A live line's closing date moved: a contract end date to check. Moved twice
 * across the stored reports, or by two years, is TenderRadar's high case.
 */
export function closingExtension(input: RadarInput): RadarResult {
  const code = 'closing_extension';
  const report = latest(input, code);
  if (isResult(report)) {
    return report;
  }
  if (report.loanDates.length === 0) {
    return notChecked(code, 'no_key_dates');
  }
  const dated = new Set(report.loanDates.map((dates) => dates.id));
  const undated = report.loans.filter((loan) => live(loan) && !dated.has(loan.id)).length;
  const findings = report.loanDates
    .filter((dates) => live(dates) && dates.revisedClosing > dates.originalClosing)
    .map((dates) => {
      const months = Math.round(monthsBetween(dates.originalClosing, dates.revisedClosing) ?? 0);
      const extensions = new Set(
        (input.isrReports ?? [])
          .flatMap((older) => older.loanDates.filter((item) => item.id === dates.id))
          .map((item) => item.revisedClosing)
          .filter((day) => day > dates.originalClosing && day <= dates.revisedClosing),
      ).size;
      return finding(
        'closing_extension',
        months >= 24 || extensions >= 2 ? 'high' : 'medium',
        'verified',
        {
          loan: dates.id,
          original: dates.originalClosing,
          revised: dates.revisedClosing,
          months,
          extensions,
          restructurings: report.restructurings.length,
        },
        [
          isrProof(report, dates.quote, dates.page, [
            printedDate(dates.originalClosing),
            printedDate(dates.revisedClosing),
          ]),
        ],
      );
    });
  return judged(code, findings, report.loanDates.length, undated);
}

/** Money cancelled from a live line. A closed line's leftover cancellation is routine. */
export function cancellation(input: RadarInput): RadarResult {
  const code = 'cancellation';
  const report = latest(input, code);
  if (isResult(report)) {
    return report;
  }
  if (report.loans.length === 0) {
    return notChecked(code, 'no_disbursement_table');
  }
  const findings = report.loans
    .filter((loan) => live(loan) && loan.cancelled > 0.005 && loan.original > 0)
    .map((loan) => {
      const share = loan.cancelled / loan.original;
      return finding(
        'cancellation',
        share >= 0.2 ? 'high' : share >= 0.05 ? 'medium' : 'low',
        'verified',
        {
          loan: loan.id,
          original: loan.original,
          cancelled: loan.cancelled,
          ...inCurrency(loan),
          share: Math.round(share * 100) / 100,
        },
        [isrProof(report, loan.quote, loan.page, [loan.id])],
      );
    });
  return findings.length === 0
    ? clear(code, { lines: report.loans.length })
    : signal(code, findings);
}

/** A material line effective for a year or more with under 5% disbursed. */
export function idleFinancing(input: RadarInput): RadarResult {
  const code = 'idle_financing';
  const report = latest(input, code);
  if (isResult(report)) {
    return report;
  }
  if (report.loans.length === 0) {
    return notChecked(code, 'no_disbursement_table');
  }
  const total = report.loans.reduce((sum, loan) => sum + loan.revised, 0);
  const findings = report.loans.flatMap((loan) => {
    const dates = report.loanDates.find((item) => item.id === loan.id);
    const age = dates === undefined ? null : monthsBetween(dates.effectiveness, input.today);
    if (
      !/^effective$/i.test(loan.status) ||
      loan.percent >= 5 ||
      loan.revised < 1 ||
      (age !== null && age < 12)
    ) {
      return [];
    }
    const share = total > 0 ? loan.revised / total : 0;
    return [
      finding(
        'idle_financing',
        share >= 0.25 ? 'high' : 'medium',
        'verified',
        {
          loan: loan.id,
          percent: loan.percent,
          revised: loan.revised,
          ...inCurrency(loan),
          share: Math.round(share * 100) / 100,
          effective: dates?.effectiveness ?? null,
        },
        [isrProof(report, loan.quote, loan.page, [loan.id])],
      ),
    ];
  });
  return findings.length === 0
    ? clear(code, { lines: report.loans.length })
    : signal(code, findings);
}
