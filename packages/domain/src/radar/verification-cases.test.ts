import { describe, expect, it } from 'vitest';

import { notice } from './__fixtures__/inputs.js';
import { restrictiveCriteria } from './criteria.js';
import { submissionPeriod } from './notice-period.js';
import { amendmentMarker } from './notice-text.js';
import { noticeFamilies, retender, retenderFrequency } from './retender.js';

/** Notice and re-tender cases found while checking the radar against TenderRadar's ten tenders (docs/RADAR.md). */
describe('cases from the ten-tender verification', () => {
  it('follows sub-package 02-2 through three rounds, not the parent package 02 (OP00477947)', () => {
    const eoi = { noticeType: 'Request for Expression of Interest' };
    const parent = notice({
      ...eoi,
      id: 'OP00238736',
      bidReference: 'KSP/QCBS/02',
      methodCode: 'QCBS',
      noticeDate: '2023-07-26',
      title:
        'Consulting services for project management, including construction supervision, for the project',
    });
    const first = notice({
      ...eoi,
      id: 'OP00328258',
      bidReference: 'KSP/QCBS/02-2',
      methodCode: 'QCBS',
      noticeDate: '2024-12-12',
      title:
        'Project management consulting services, including technical supervision, for sewerage in Nukus, Takhiatash and Khojeyli',
    });
    const second = notice({
      ...eoi,
      id: 'OP00421365',
      bidReference: 'KSP-QCBS-02-2',
      methodCode: 'QCBS',
      noticeDate: '2026-01-19',
      title:
        'Selection of Consultant for Construction Supervision for KSP-W-ICB-02 - "Construction of the WWTP in the city of Takhiatash and Khodjeyli" and KSP-W-NCB-05',
    });
    const works = notice({
      id: 'OP00436773',
      bidReference: 'KSP-W-ICB-02',
      methodCode: 'RFB',
      noticeDate: '2026-04-06',
      title: 'Construction of the WWTP in the city of Takhiatash and Khodjeyli',
    });
    const third = notice({
      ...eoi,
      id: 'OP00477947',
      bidReference: 'KSP-CQS-02/2',
      methodCode: 'CQS',
      noticeDate: '2026-10-29',
      title:
        'Consulting services for construction supervision for Contracts No. KSP-W-ICB-02 and No. KSP-W-NCB-05',
    });
    const families = noticeFamilies([parent, first, second, works, third]);
    expect(families.map((family) => family.notices.map((member) => member.id))).toEqual([
      ['OP00328258', 'OP00421365', 'OP00477947'],
    ]);
    expect(retender(third, families)).toMatchObject({
      severity: 'medium',
      findings: [
        { kind: 'retender_method_change', facts: { rounds: 3, methods: 'QCBS → QCBS → CQS' } },
      ],
    });
  });

  it('keeps packages that only share a serial number apart, and joins each re-bid to its own (P158372)', () => {
    const notices = [
      notice({
        id: 'OP00104867',
        bidReference: 'AMP/C1/IC/01',
        methodCode: 'INDV',
        noticeDate: '2020-11-11',
        noticeType: 'Request for Expression of Interest',
        title: 'International Advisor on establishment of turnkey intensive orchards and vineyards',
      }),
      notice({
        id: 'OP00121749',
        bidReference: 'AMP/C1/CQS/01',
        methodCode: 'CQS',
        noticeDate: '2021-03-19',
        noticeType: 'Request for Expression of Interest',
        title: 'Company/laboratory to conduct soil and water analysis',
      }),
      notice({
        id: 'OP00152684',
        bidReference: 'AMP/C1/CW/01',
        methodCode: 'RFB',
        noticeDate: '2021-11-01',
        noticeType: 'Invitation for Bids',
        title: 'Reconstruction of the former building of the academic lyceum in Fergana region',
      }),
      notice({
        id: 'OP00252966',
        bidReference: 'AMP/C1/RFP/01',
        methodCode: 'RFP',
        noticeDate: '2023-10-17',
        noticeType: 'Invitation for Bids',
        title: 'Establishment of an intensive orchard in Altynsay district, Surkhandarya region',
      }),
      notice({
        id: 'OP00272515',
        bidReference: 'AMP/C1/RFP/01-RB',
        methodCode: 'RFP',
        noticeDate: '2024-02-08',
        noticeType: 'Invitation for Bids',
        title: 'Establishment of an intensive orchard in Altynsay district, Surkhandarya region',
      }),
      notice({
        id: 'OP00268255',
        bidReference: 'AMP/C1/RFB/43',
        methodCode: 'RFB',
        noticeDate: '2024-01-15',
        noticeType: 'Invitation for Bids',
        title:
          'Procurement of farm machinery for Scientific-Research Institute of Horticulture, Viticulture and Winemaking',
      }),
      notice({
        id: 'OP00286441',
        bidReference: 'AMP/C1/RFB/54',
        methodCode: 'RFB',
        noticeDate: '2024-04-26',
        noticeType: 'Invitation for Bids',
        title:
          'Procurement of small machinery for Scientific-Research Institute of Horticulture, Viticulture and Winemaking',
      }),
    ];
    expect(
      noticeFamilies(notices).map((family) => family.notices.map((member) => member.id)),
    ).toEqual([['OP00252966', 'OP00272515']]);
  });

  it('does not call a package advertised again after its award a re-tender (P178286)', () => {
    const eoi = {
      noticeType: 'Request for Expression of Interest',
      methodCode: 'QCBS',
      title:
        'Consulting company for development of Feasibility Study of Tar Small Hydropower Project',
    };
    const first = notice({
      ...eoi,
      id: 'OP00264162',
      bidReference: 'KG/KRED/CS/2023/QCBS-01',
      noticeDate: '2024-01-10',
    });
    const awarded = notice({
      ...eoi,
      id: 'OP00330337',
      noticeType: 'Contract Award',
      bidReference: 'KG/KRED/CS/2023/QCBS-01',
      noticeDate: '2024-12-25',
    });
    const again = notice({
      ...eoi,
      id: 'OP00358466',
      bidReference: 'KG/KRED/CS/2023/QCBS-001',
      noticeDate: '2025-06-06',
    });
    expect(noticeFamilies([first, awarded, again])).toEqual([]);
    expect(noticeFamilies([first, again])).toHaveLength(1);
  });

  it('does not join one job title advertised under two numbering schemes (P181029)', () => {
    const eoi = {
      noticeType: 'Request for Expression of Interest',
      methodCode: 'INDV',
      title: 'Gender Specialist',
    };
    const notices = [
      notice({
        ...eoi,
        id: 'OP00343781',
        bidReference: 'RHPP/CS/IC/04/L',
        noticeDate: '2025-03-06',
      }),
      notice({
        ...eoi,
        id: 'OP00380732',
        bidReference: 'TJ-PMG-CS-INDV-6',
        noticeDate: '2025-09-29',
      }),
    ];
    expect(noticeFamilies(notices)).toEqual([]);
  });

  it('reports one re-advertised assignment as context, not as a habit', () => {
    const notices = [
      notice({
        id: 'A',
        bidReference: 'TRACE/RFB/OPBRC/01-2024',
        noticeType: 'Invitation for Bids',
        methodCode: 'RFB',
        noticeDate: '2024-06-27',
        title: 'Road maintenance works',
      }),
      notice({
        id: 'B',
        bidReference: 'TRACE/RFB/OPBRC/01-2025',
        noticeType: 'Invitation for Bids',
        methodCode: 'RFB',
        noticeDate: '2025-07-09',
        title: 'Road maintenance works',
      }),
    ];
    expect(retenderFrequency(notices, noticeFamilies(notices), '2026-11-22')).toMatchObject({
      outcome: 'signal',
      severity: 'info',
    });
  });

  it('asks a person about revenue and liquid-asset floors on a consultant shortlist (OP00438519)', () => {
    const body =
      'Shortlisting criteria: (iii) the firm must demonstrate an annual revenue of at least USD 2 (two) million equivalent in each of the last (2) two reporting years (2023-2024), supported by audited financial statements; (iv) the firm should have liquid assets of at least USD 1 (one) million (as of December 31, 2024) to cover potential cash flow gaps.';
    const result = restrictiveCriteria(notice({ bodyText: body }));
    expect(result).toMatchObject({
      outcome: 'signal',
      findings: [
        { kind: 'criteria_turnover', confidence: 'human_check' },
        { kind: 'criteria_turnover' },
      ],
    });
  });

  it('finds an extension after a long header and measures from the restated date (OP00477739)', () => {
    const header = `REQUEST FOR EXPRESSIONS OF INTEREST. COUNTRY: Central Asia region. ${'Grant No.: D0247. '.repeat(40)}`;
    const body = `${header}This is in reference to the EoI dated October 30, 2026. The deadline for submitting EoIs is extended from Novembre 30, 2026 to December 15, 2026.`;
    expect(amendmentMarker(body)).not.toBeNull();
    const amended = notice({
      noticeDate: '2026-11-24',
      deadlineDate: '2026-12-15',
      bodyText: body,
    });
    expect(submissionPeriod(amended)).toMatchObject({
      outcome: 'clear',
      checked: { published: '2026-10-30' },
    });
  });
});
