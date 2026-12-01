import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { isrDate, parseIsr } from './isr-parse.js';

function fixture(name: string) {
  const text = readFileSync(new URL(`./__fixtures__/${name}`, import.meta.url), 'utf8');
  const report = parseIsr(text, { documentId: name, url: 'https://documents.worldbank.org/x.pdf' });
  if (report === null) {
    throw new Error(`${name} did not parse`);
  }
  return report;
}

describe('isrDate', () => {
  it('reads the ISR date format', () => {
    expect(isrDate('30-Jun-2027')).toBe('2027-06-30');
    expect(isrDate('31-Xyz-2027')).toBeNull();
    expect(isrDate(undefined)).toBeNull();
  });
});

describe('parseIsr', () => {
  it('reads ratings, loans, key dates and restructurings (P162263, Seq 13)', () => {
    const report = fixture('isr-p162263-seq13.txt');
    expect(report.sequence).toBe(13);
    expect(report.archivedOn).toBe('2026-06-23');
    expect(report.pdo).toMatchObject({
      previous: 'Moderately Satisfactory',
      current: 'Moderately Unsatisfactory',
      page: 1,
    });
    expect(report.implementation).toMatchObject({
      previous: 'Moderately Satisfactory',
      current: 'Moderately Unsatisfactory',
    });
    expect(
      report.loans.map((loan) => [loan.id, loan.revised, loan.disbursed, loan.percent]),
    ).toEqual([
      ['IDA-65540', 49, 43.65, 89.08],
      ['IDA-65550', 190, 0.48, 0.25],
      ['TF-B2646', 4, 1.36, 34],
    ]);
    expect(report.loans[1]?.page).toBe(11);
    expect(report.loanDates.find((dates) => dates.id === 'TF-B2646')).toMatchObject({
      effectiveness: '2022-03-31',
      originalClosing: '2025-06-30',
      revisedClosing: '2027-04-30',
    });
    expect(report.restructurings).toEqual(['2021-05-17', '2025-05-19']);
  });

  it('reads a cancellation and the "Historical Disbursed" column in its place (P158372)', () => {
    const report = fixture('isr-p158372.txt');
    const line = report.loans.find((loan) => loan.id === 'IDA-65500');
    expect(line).toMatchObject({
      original: 100,
      revised: 84.7,
      cancelled: 15.3,
      disbursed: 78.8,
      percent: 93.03,
    });
  });

  it("reads a first ISR's single ratings and an empty disbursement table (P509487, Seq 1)", () => {
    const report = fixture('isr-p509487-seq1.txt');
    expect(report.sequence).toBe(1);
    expect(report.pdo).toMatchObject({ previous: null, current: 'Satisfactory' });
    expect(report.loans).toEqual([]);
  });

  it('reads the team leaders on the cover (P178286)', () => {
    const report = fixture('isr-p178286-seq8.txt');
    expect(report.teamLeaders).toEqual(['Federico Querio', 'Jianping Zhao']);
    expect(report.teamLeaderQuote).toContain('Team Leader: Federico Querio');
  });

  it('refuses a document that is not an ISR', () => {
    expect(parseIsr('Project Appraisal Document', { documentId: 'x', url: null })).toBeNull();
  });
});
