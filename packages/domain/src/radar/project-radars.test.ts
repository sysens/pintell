import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { award, bidder, input, notice } from './__fixtures__/inputs.js';
import {
  directSelectionShare,
  shortSubmissionShare,
  supplierConcentration,
} from './buyer-radars.js';
import type { IsrReport } from './isr-types.js';
import { parseIsr } from './isr-parse.js';
import { inspectionPanel, teamLeadChange } from './project-context.js';
import {
  cancellation,
  closingExtension,
  disbursementLag,
  idleFinancing,
  isrRating,
} from './project-radars.js';

function isr(name: string): IsrReport {
  const text = readFileSync(new URL(`./__fixtures__/${name}`, import.meta.url), 'utf8');
  const report = parseIsr(text, {
    documentId: name,
    url: 'https://documents.worldbank.org/isr.pdf',
  });
  if (report === null) {
    throw new Error(name);
  }
  return report;
}

describe('project health from the ISR (P162263, Seq 13, as of 22 Nov 2026)', () => {
  const context = input({ isrReports: [isr('isr-p162263-seq13.txt')] });

  it('reports both ratings down to Moderately Unsatisfactory as high', () => {
    const result = isrRating(context);
    expect(result).toMatchObject({ outcome: 'signal', severity: 'high' });
    expect(result.findings.map((item) => item.facts.rating)).toEqual(['pdo', 'implementation']);
    expect(result.findings[0]?.evidence[0]).toMatchObject({
      page: 1,
      url: 'https://documents.worldbank.org/isr.pdf#page=1',
    });
  });

  it('judges disbursement per live line against its own closing date', () => {
    const result = disbursementLag(context);
    expect(result.findings.map((item) => [item.facts.loan, item.severity])).toEqual([
      ['IDA-65550', 'high'],
    ]);
  });

  it('finds the idle line and the extended trust fund', () => {
    expect(idleFinancing(context).findings.map((item) => [item.facts.loan, item.severity])).toEqual(
      [['IDA-65550', 'high']],
    );
    expect(
      closingExtension(context).findings.map((item) => [
        item.facts.loan,
        item.facts.months,
        item.severity,
      ]),
    ).toEqual([['TF-B2646', 22, 'medium']]);
  });

  it('says "no ISR" rather than "clear" for a project without one', () => {
    expect(isrRating(input())).toMatchObject({ outcome: 'not_checked', reason: 'no_isr' });
  });

  it('never calls a line whose key dates did not read clean', () => {
    const report = isr('isr-p162263-seq13.txt');
    const without = (id: string) =>
      input({
        isrReports: [{ ...report, loanDates: report.loanDates.filter((item) => item.id !== id) }],
      });
    // IDA-65550 lags; without its dates the rest is on pace, which proves nothing about it.
    expect(disbursementLag(without('IDA-65550'))).toMatchObject({
      outcome: 'not_checked',
      reason: 'no_key_dates',
      checked: { lines: 3, undated: 1 },
    });
    expect(disbursementLag(without('IDA-65540'))).toMatchObject({
      outcome: 'signal',
      severity: 'high',
      checked: { lines: 3, undated: 1 },
    });
    expect(closingExtension(without('TF-B2646'))).toMatchObject({
      outcome: 'not_checked',
      reason: 'no_key_dates',
      checked: { lines: 2, undated: 1 },
    });
  });

  it('rates a closing moved twice across the ISRs high, and any extension at least medium', () => {
    const report = isr('isr-p162263-seq13.txt');
    const moved = (revisedClosing: string) => ({
      ...report,
      loanDates: report.loanDates.map((item) =>
        item.id === 'TF-B2646' ? { ...item, revisedClosing } : item,
      ),
    });
    // The older report had TF-B2646 closing 30 June 2026; this one 30 April 2027.
    const twice = closingExtension(input({ isrReports: [report, moved('2026-06-30')] }));
    expect(twice.findings.map((item) => [item.facts.extensions, item.severity])).toEqual([
      [2, 'high'],
    ]);
    const short = closingExtension(input({ isrReports: [moved('2025-09-30')] }));
    expect(short.findings.map((item) => [item.facts.months, item.severity])).toEqual([
      [3, 'medium'],
    ]);
  });
});

describe('cancellation (P158372)', () => {
  it('reports the 15% cancelled from IDA-65500 as medium', () => {
    const result = cancellation(input({ isrReports: [isr('isr-p158372.txt')] }));
    expect(
      result.findings.map((item) => [item.facts.loan, item.facts.share, item.severity]),
    ).toEqual([['IDA-65500', 0.15, 'medium']]);
    expect(result.findings[0]?.facts).not.toHaveProperty('currency');
  });

  it('carries the currency an older ISR reports its amounts in (P089566, 2014, XDR)', () => {
    const report = isr('isr-p089566-old.txt');
    const cancelled = {
      ...report,
      loans: report.loans.map((loan) =>
        loan.id === 'IDA-H7580' ? { ...loan, cancelled: 1.2 } : loan,
      ),
    };
    const result = cancellation(input({ isrReports: [cancelled] }));
    expect(result.findings.map((item) => item.facts)).toEqual([
      { loan: 'IDA-H7580', original: 6.6, cancelled: 1.2, currency: 'XDR', share: 0.18 },
    ]);
  });
});

describe('team lead and Inspection Panel', () => {
  it('needs two ISRs that name a leader before it compares', () => {
    const latest = isr('isr-p178286-seq8.txt');
    expect(teamLeadChange(input({ isrReports: [latest] }))).toMatchObject({
      outcome: 'not_checked',
    });
    const earlier = { ...latest, archivedOn: '2025-11-04', teamLeaders: ['Yuriy Myroshnychenko'] };
    expect(teamLeadChange(input({ isrReports: [latest, earlier] }))).toMatchObject({
      outcome: 'signal',
      severity: 'info',
    });
  });

  it('matches panel cases by project id', () => {
    const panelCase = {
      id: 'rogun',
      title: 'Tajikistan: Rogun Hydropower',
      country: 'Tajikistan',
      year: 2025,
      stage: 'Registered',
      url: 'https://www.inspectionpanel.org/panel-cases/rogun',
      projectIds: ['P181029'],
    };
    expect(inspectionPanel(input({ panelCases: [panelCase] }))).toMatchObject({ outcome: 'clear' });
    const base = input().project;
    const rogun = input({
      panelCases: [panelCase],
      project: base === null ? null : { ...base, id: 'P181029' },
    });
    expect(inspectionPanel(rogun)).toMatchObject({ outcome: 'signal', severity: 'medium' });
    expect(inspectionPanel(input())).toMatchObject({
      outcome: 'not_checked',
      reason: 'no_panel_data',
    });
  });
});

describe('buyer history', () => {
  it('lists repeat winners as information and a dominant one as concentration', () => {
    const wins = (firm: string, ids: string[], usd: number) =>
      ids.map((id) => award(id, [bidder(firm)], { contractPrice: usd, evaluatedPrice: usd }));
    const awards = [
      ...wins('MESMER-EAST', ['A1', 'A2', 'A3'], 9_000_000),
      ...wins('TANA ENERGY', ['B1', 'B2'], 1_000_000),
      ...wins('OTHER', ['C1'], 500_000),
    ];
    const result = supplierConcentration(input({ projectAwards: awards }));
    expect(result.findings.map((item) => [item.kind, item.facts.firm, item.severity])).toEqual([
      ['supplier_concentration', 'MESMER-EAST', 'medium'],
      ['incumbent', 'TANA ENERGY', 'info'],
    ]);
  });

  it('counts one Turkish firm under its Turkish and English spellings once', () => {
    const won = (id: string, firm: string, usd: number) =>
      award(id, [bidder(firm)], { contractPrice: usd, evaluatedPrice: usd });
    const awards = [
      won('K1', 'Kalyon Grup İnşaat Sanayi ve Ticaret A.Ş.', 4_000_000),
      won('K2', 'KALYON GROUP INSAAT SANAYI VE TICARET ANONIM SIRKETI', 4_000_000),
      won('K3', 'Kalyon Group Insaat LLC', 4_000_000),
      won('O1', 'OTHER ONE', 3_000_000),
      won('O2', 'OTHER TWO', 3_000_000),
    ];
    const result = supplierConcentration(input({ projectAwards: awards }));
    expect(result.findings[0]).toMatchObject({
      kind: 'supplier_concentration',
      facts: { wins: 3, share: 0.67 },
    });
  });

  it('counts the share of direct awards, UN agencies apart', () => {
    const direct = (id: string) => {
      const item = award(id, [bidder('LLC BARS CONSULTING')]);
      return { ...item, notice: { ...item.notice, methodCode: 'DIR' } };
    };
    const awards = [
      direct('D1'),
      direct('D2'),
      award('R1', [bidder('X')]),
      award('R2', [bidder('Y')]),
      award('R3', [bidder('Z')]),
    ];
    expect(directSelectionShare(input({ projectAwards: awards }))).toMatchObject({
      outcome: 'signal',
      severity: 'medium',
      checked: { share: 0.4 },
    });
  });

  it("finds a PIU's habit of short EOI periods (KRED: 6 of 8 under ten days)", () => {
    const eoi = (id: string, from: string, to: string) =>
      notice({ id, noticeDate: from, deadlineDate: to, methodCode: 'QCBS' });
    const notices = [
      eoi('E1', '2024-01-10', '2024-01-18'),
      eoi('E2', '2024-10-22', '2024-10-31'),
      eoi('E3', '2024-12-09', '2024-12-18'),
      eoi('E4', '2025-06-06', '2025-06-13'),
      eoi('E5', '2026-04-13', '2026-04-20'),
      eoi('E6', '2026-09-06', '2026-09-10'),
      eoi('E7', '2025-01-10', '2025-02-10'),
      eoi('E8', '2025-03-10', '2025-04-10'),
    ];
    expect(shortSubmissionShare(input({ projectNotices: notices }))).toMatchObject({
      outcome: 'signal',
      severity: 'high',
      checked: { short: 6, checked: 8 },
    });
  });
});
