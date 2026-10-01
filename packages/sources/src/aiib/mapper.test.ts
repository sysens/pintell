import { isUsefulAward, parseAwardText } from '@pintell/domain/tenders';
import { describe, expect, it } from 'vitest';

import { PLAIN_COUNTRY_CONTEXT } from '../shared/text.js';
import type { AiibRow } from './listing-parser.js';
import { aiibNoticeId, aiibRowId, mapAiibNotice } from './mapper.js';

const ROW: AiibRow = {
  id: 'Sep 25, 2026',
  cd: 'Oct 5, 2026',
  mb: 'Uzbekistan',
  pj: 'Water Project',
  ds: '',
  cr: '',
  sd: '',
  pc: '',
  st: 'Water',
  ct: 'Notices',
  tp: 'Specific Procurement Notice',
  dc: '/en/file.pdf',
};

const AWARD: AiibRow = {
  ...ROW,
  cd: '',
  ds: 'Construction Works for Sewerage Network',
  cr: 'Hisorakgidroqurilish LLC',
  sd: 'Aug. 1, 2025',
  pc: 'USD 15,996,193.29',
  ct: 'Contract Awards',
  tp: 'Contract Award Notice',
};

describe('mapAiibNotice', () => {
  it('maps a bidding notice onto the shared opportunity wording', () => {
    const notice = mapAiibNotice(ROW, PLAIN_COUNTRY_CONTEXT);
    expect(notice).toMatchObject({
      id: aiibNoticeId(ROW),
      source: 'aiib',
      noticeType: 'Invitation for Bids',
      title: 'Specific Procurement Notice: Water Project',
      country: 'Uzbekistan',
      noticeDate: '2026-09-25',
      deadlineDate: '2026-10-05',
      procurementGroup: '',
      sourceUrl: 'https://www.aiib.org/en/file.pdf',
    });
    expect(notice.opportunity.kind).toBe('current');
    expect(notice.opportunity.sectorLabels).toEqual(['Water']);
    expect(notice.contact.webUrl).toBe('');
  });

  it('files a contract award so the award parser reads its winner, price and date', () => {
    const notice = mapAiibNotice(AWARD, PLAIN_COUNTRY_CONTEXT);
    expect(notice.noticeType).toBe('Contract Award');
    expect(notice.title).toBe('Construction Works for Sewerage Network');
    const award = parseAwardText(notice.bodyText);
    expect(isUsefulAward(award)).toBe(true);
    expect(award).toMatchObject({ awardDate: '2025-08-01', contractPrice: '15996193.29' });
    expect(award.winner?.name).toBe('Hisorakgidroqurilish LLC');
  });

  it('puts procurement plans and general notices in the forecast', () => {
    const plan = { ...ROW, ct: 'Procurement Plan', tp: 'Procurement Plan' };
    const general = { ...ROW, tp: 'General Procurement Notice' };
    expect(mapAiibNotice(plan, PLAIN_COUNTRY_CONTEXT).opportunity.kind).toBe('upcoming');
    expect(mapAiibNotice(general, PLAIN_COUNTRY_CONTEXT).opportunity.kind).toBe('upcoming');
  });

  it('names no country for N/A and multi-country rows', () => {
    expect(mapAiibNotice({ ...ROW, mb: 'N/A' }, PLAIN_COUNTRY_CONTEXT).countries).toEqual([]);
    expect(mapAiibNotice({ ...ROW, mb: 'Multicountry' }, PLAIN_COUNTRY_CONTEXT).country).toBe('');
  });
});

describe('aiibNoticeId', () => {
  it('keeps a notice’s id when its deadline, signing date or sector is revised', () => {
    expect(aiibNoticeId({ ...ROW, cd: 'Oct 20, 2026', st: 'Energy' })).toBe(aiibNoticeId(ROW));
    expect(aiibNoticeId({ ...AWARD, sd: 'Sep. 2, 2025' })).toBe(aiibNoticeId(AWARD));
  });

  it('tells apart the contracts one award document lists', () => {
    expect(aiibNoticeId({ ...AWARD, cr: 'Another LLC' })).not.toBe(aiibNoticeId(AWARD));
    expect(aiibNoticeId({ ...AWARD, pc: 'USD 1.00' })).not.toBe(aiibNoticeId(AWARD));
  });

  it('falls back to every field when two rows share their lasting fields', () => {
    const revised = { ...ROW, cd: 'Oct 20, 2026' };
    expect(aiibRowId(revised)).not.toBe(aiibRowId(ROW));
    expect(aiibRowId(ROW)).toMatch(/^AIIB-[0-9a-f]{24}$/u);
  });
});
