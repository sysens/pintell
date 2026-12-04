import { describe, expect, it } from 'vitest';

import { notice } from './__fixtures__/inputs.js';
import { noticeFamilies, retender } from './retender.js';

describe('re-tenders numbered on by the buyer', () => {
  it('finds a re-tender the buyer numbered on, when the long title stays (TenderRadar gold set)', () => {
    const school =
      'Reconstruction of school No. 2 named after A. Osmonbekov in the village of Ak-Suu, Aksy district, Jalal-Abad region';
    const first = notice({
      id: 'OP00455087',
      bidReference: 'KG-CW/RFB-25/AF-2026-3',
      methodCode: 'RFB',
      noticeDate: '2026-07-07',
      noticeType: 'Invitation for Bids',
      title: school,
    });
    const again = notice({
      id: 'OP00463953',
      bidReference: 'KG-CW/RFB-25/AF-2026-4',
      methodCode: 'RFB',
      noticeDate: '2026-08-21',
      noticeType: 'Invitation for Bids',
      title: school,
    });
    expect(retender(again, noticeFamilies([first, again]))).toMatchObject({ outcome: 'signal' });
    const office = (id: string, reference: string, date: string, unit: string) =>
      notice({
        id,
        bidReference: reference,
        methodCode: 'RFQ',
        noticeDate: date,
        noticeType: 'Invitation for Bids',
        title: `Procurement of Priority Equipment for the offices of ${unit} and Committee on Housing and Communal Services under the Cabinet`,
      });
    const rfq = office('OP00460446', 'CHCS-WSIP/AF-G-002', '2026-08-04', 'PIU');
    const rfq2 = office('OP00475132', 'CHCS-WSIP/AF-G-002/1', '2026-10-14', 'PIC');
    expect(retender(rfq2, noticeFamilies([rfq, rfq2]))).toMatchObject({ outcome: 'signal' });
    // An earlier number than the first, or a short shared title, stays two packages.
    const back = { ...again, bidReference: 'KG-CW/RFB-25/AF-2026-2' };
    expect(noticeFamilies([first, back])).toEqual([]);
    const short = (id: string, reference: string, date: string) =>
      notice({
        id,
        bidReference: reference,
        noticeDate: date,
        title: 'Supply of office furniture',
      });
    expect(
      noticeFamilies([
        short('A', 'UZ-PIU-G-01', '2026-01-01'),
        short('B', 'UZ-PIU-G-02', '2026-02-01'),
      ]),
    ).toEqual([]);
  });
});
