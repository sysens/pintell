import type { RadarAward, RadarBidder, RadarInput, RadarNotice } from '../inputs.js';
import { prepareRadarSanctions, type RadarSanction } from '../sanctions.js';

export function notice(overrides: Partial<RadarNotice> = {}): RadarNotice {
  return {
    id: 'OP00000001',
    noticeType: 'Request for Expression of Interest',
    noticeDate: '2026-09-07',
    deadlineDate: '2026-09-25',
    deadlineTime: '16:00',
    methodCode: 'QCBS',
    methodName: 'Quality And Cost-Based Selection',
    procurementGroup: 'CS',
    bidReference: 'UZ-PIU-CS-QCBS-01',
    title: 'Design and supervision consultant',
    contactEmail: 'piu@agency.uz',
    bodyText: '',
    country: 'Uzbekistan',
    url: 'https://projects.worldbank.org/en/projects-operations/procurement-detail/OP00000001',
    ...overrides,
  };
}

export function bidder(name: string, overrides: Partial<RadarBidder> = {}): RadarBidder {
  return {
    role: 'awarded',
    name,
    country: 'Uzbekistan',
    price: null,
    currency: 'USD',
    rejectionReason: null,
    jvMembers: [],
    ...overrides,
  };
}

export function award(
  id: string,
  bidders: readonly RadarBidder[],
  overrides: Partial<RadarAward> = {},
): RadarAward {
  return {
    notice: notice({
      id,
      noticeType: 'Contract Award',
      methodCode: 'RFB',
      bidReference: `REF-${id}`,
      noticeDate: '2026-05-10',
    }),
    currency: 'USD',
    bidOpeningPrice: null,
    evaluatedPrice: 1_000_000,
    contractPrice: 1_000_000,
    awardDate: '2026-04-20',
    bidders,
    ...overrides,
  };
}

export function sanction(name: string, overrides: Partial<RadarSanction> = {}): RadarSanction {
  return {
    id: `s-${name}`,
    name,
    aliases: [],
    source: 'idb',
    sanctionedBy: 'World Bank',
    country: 'China',
    nationality: null,
    practice: 'Fraudulent practice',
    from: '2024-08-22',
    until: '2027-07-22',
    ...overrides,
  };
}

export function input(
  overrides: Partial<RadarInput> = {},
  sanctions: readonly RadarSanction[] = [],
): RadarInput {
  return {
    today: '2026-11-22',
    notice: notice(),
    project: {
      id: 'P162263',
      name: 'Water Services',
      country: 'Uzbekistan',
      implementingAgency: 'UzSuvta’minot',
      teamLead: null,
      approvalDate: '2020-03-12',
      closingDate: '2027-06-30',
    },
    projectNotices: [],
    projectAwards: [],
    ownAward: null,
    sanctions: {
      entries: prepareRadarSanctions(sanctions),
      fetchedAt: sanctions.length === 0 ? null : '2026-11-20T02:28:00Z',
    },
    isrReports: null,
    panelCases: null,
    panelDocuments: [],
    estimates: new Map(),
    usdRate: (currency, date) =>
      currency === 'UZS'
        ? { usdPerUnit: 1 / 12_000, date }
        : currency === 'EUR'
          ? { usdPerUnit: 1.08, date }
          : null,
    peers: {
      singleBidShareByCountry: new Map([['Uzbekistan', { share: 0.25, sample: 400 }]]),
      massRejectionShareByCountry: new Map([['Uzbekistan', { share: 0.22, sample: 2522 }]]),
    },
    ...overrides,
  };
}
