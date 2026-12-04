import type { AwardFeedItem } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';
import { type CellObject, read, utils } from 'xlsx';

import { workbookBytes } from '@/lib/export/workbook';
import { EOI_RULE, READY_RADAR } from '@/testing/radar-response';

import { type RadarReportInput, radarSheets } from './radar-report';
import type { RadarReportTexts } from './radar-report-words';

/** Every word as its key, so the tests read what the builder asked for. */
const TEXTS: RadarReportTexts = {
  sheet: {
    summary: 'Summary',
    signals: 'Signals',
    coverage: 'Coverage',
    awards: 'Awards',
    manual: 'Manual checks',
    sources: 'Sources',
  },
  label: (key) => `label:${key}`,
  column: (key) => `column:${key}`,
  code: (result) => `code:${result.code}`,
  hint: (result) => `hint:${result.code}`,
  scope: (result) => `scope:${result.scope}`,
  basis: (result) => `basis:${result.basis}`,
  outcome: (result) => `outcome:${result.outcome}`,
  severity: (severity) => `severity:${severity}`,
  confidence: (finding) => `confidence:${finding.confidence}`,
  reason: (result) => `reason:${result.reason ?? '-'}`,
  finding: (finding) => `finding:${finding.kind}`,
  clear: (result) => `clear:${result.code}`,
  whatToDo: (result) => `do:${result.code}`,
  evidenceKind: (evidence) => `kind:${evidence.kind}`,
  role: (role) => `role:${role}`,
  date: (iso) => iso,
  money: (money) => `${money.currency} ${String(money.amount)}`,
  provenance: ['Computed 30 November 2026'],
  description: 'about',
  readMe: 'read me',
  projectPending: 'pending',
  awardsShown: (shown, total) => `${String(shown)}/${String(total)}`,
  noAwards: 'no awards',
  manual: [{ name: 'Contract amendments', how: 'Ask in a clarification request.' }],
};

const AWARD: AwardFeedItem = {
  noticeId: 'OP00400001',
  title: 'Supply of water meters',
  countries: ['Uzbekistan'],
  category: 'supply',
  subcategory: null,
  projectId: 'P178286',
  projectName: 'Water project',
  sourceUrl: 'https://projects.worldbank.org/en/projects-operations/procurement-detail/OP00400001',
  awardDate: '2026-05-01',
  contractPrice: { amount: 1_200_000, currency: 'USD' },
  contractDuration: null,
  bidders: {
    awarded: [bidder('Aday Grup', { amount: 1_200_000, currency: 'USD' })],
    evaluated: [bidder('=HYPERLINK("http://x")', { amount: 1_300_000, currency: 'USD' })],
    rejected: [{ ...bidder('Royal Dizayn', null), reason: 'Not responsive' }],
  },
};

function bidder(name: string, price: AwardFeedItem['contractPrice']) {
  return {
    name,
    country: 'Uzbekistan',
    companySlug: null,
    website: null,
    websiteSource: null,
    jvMembers: [],
    bidPrice: price,
    evaluatedPrice: null,
    reason: null,
  };
}

const INPUT: RadarReportInput = {
  subject: {
    kind: 'notice',
    id: 'OP00463901',
    title: 'Consultancy for the water project',
    country: 'Uzbekistan',
    projectId: 'P178286',
    pageUrl: 'https://pintell.uz/en/tenders/OP00463901/consultancy',
  },
  radar: READY_RADAR,
  awards: { items: [AWARD], total: 1 },
};

const sheetOf = (name: string, input = INPUT) => {
  const sheet = radarSheets(input, TEXTS).find((candidate) => candidate.name === name);
  if (sheet === undefined) {
    throw new Error(`no sheet ${name}`);
  }
  return sheet.rows;
};

describe('radarSheets', () => {
  it('has TenderRadar’s sheets, in order', () => {
    expect(radarSheets(INPUT, TEXTS).map((sheet) => sheet.name)).toEqual([
      'Summary',
      'Signals',
      'Coverage',
      'Awards',
      'Manual checks',
      'Sources',
    ]);
  });

  it('writes one finding a row with its quote, the Bank rule and an empty reviewer-notes column', () => {
    const [header, ...rows] = sheetOf('Signals');
    expect(header?.at(-1)).toBe('column:notes');
    expect(rows).toHaveLength(2);
    const eoi = rows.find((row) => row.includes('code:submission_period'));
    expect(eoi).toEqual([
      expect.any(Number),
      'scope:notice',
      'severity:high',
      'code:submission_period',
      'basis:rule',
      'finding:submission_period_short',
      'severity:high',
      'confidence:verified',
      'do:submission_period',
      '“Published: 2026-09-06 · Deadline: 2026-09-10” — kind:notice_fields · OP00463901',
      '2026-09-10',
      'https://projects.worldbank.org/en/projects-operations/procurement-detail/OP00463901',
      `${EOI_RULE.paragraph} — ${EOI_RULE.title}`,
      EOI_RULE.quote,
      EOI_RULE.url,
      null,
    ]);
    expect(rows.map((row) => row[0])).toEqual([1, 2]);
  });

  it('covers every check: what a clear one read, why one could not run or does not apply', () => {
    const rows = sheetOf('Coverage').slice(1);
    expect(rows.map((row) => [row[1], row[3], row[6]])).toEqual([
      ['code:webmail_contact', 'outcome:signal', 'hint:webmail_contact'],
      ['code:submission_period', 'outcome:signal', 'hint:submission_period'],
      ['code:deadline_text', 'outcome:clear', 'clear:deadline_text'],
      ['code:single_bid', 'outcome:not_applicable', 'reason:no_award'],
      ['code:team_lead_change', 'outcome:not_checked', 'reason:no_team_lead_history'],
    ]);
  });

  it('lists the project’s awards bidder by bidder, the contract price on the winner', () => {
    const rows = sheetOf('Awards').slice(1);
    expect(rows.map((row) => [row[3], row[4], row[9], row[10]])).toEqual([
      ['role:awarded', 'Aday Grup', 'USD 1200000', null],
      ['role:evaluated', '=HYPERLINK("http://x")', null, null],
      ['role:rejected', 'Royal Dizayn', null, 'Not responsive'],
    ]);
    expect(sheetOf('Awards', { ...INPUT, awards: null }).slice(1)).toEqual([['no awards']]);
  });

  it('names each source once, the Regulations included', () => {
    const links = sheetOf('Sources')
      .slice(1)
      .map((row) => row[2]);
    expect(links).toEqual([
      'https://projects.worldbank.org/en/projects-operations/procurement-detail/OP00463901',
      EOI_RULE.url,
    ]);
  });

  it('cuts a cell Excel could not hold and keeps the rest of the summary', () => {
    const long = { ...INPUT, subject: { ...INPUT.subject, title: 'x'.repeat(40_000) } };
    const title = sheetOf('Summary', long).find((row) => row[0] === 'label:title');
    expect(String(title?.[1]).length).toBeLessThanOrEqual(32_001);
    expect(sheetOf('Summary').find((row) => row[0] === 'label:awards')?.[1]).toBe('1/1');
  });
});

describe('workbookBytes', () => {
  it('writes a workbook Excel reads back, a text starting with "=" kept as text', () => {
    const book = read(workbookBytes(radarSheets(INPUT, TEXTS)));
    expect(book.SheetNames).toHaveLength(6);
    const awards = book.Sheets.Awards;
    if (awards === undefined) {
      throw new Error('no awards sheet');
    }
    const cell = awards.E3 as CellObject | undefined;
    expect(cell?.t).toBe('s');
    expect(cell?.f).toBeUndefined();
    expect(utils.sheet_to_json<string[]>(awards, { header: 1 })[2]?.[4]).toBe(
      '=HYPERLINK("http://x")',
    );
  });
});
