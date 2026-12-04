import type { IsrReport } from './isr-types.js';
import type { PreparedSanction } from './sanctions.js';

/** One notice as the radar reads it. Dates are `YYYY-MM-DD`. */
export interface RadarNotice {
  readonly id: string;
  readonly noticeType: string | null;
  readonly noticeDate: string | null;
  readonly deadlineDate: string | null;
  /** Upstream's free-text clock (`16:00`); no zone. */
  readonly deadlineTime: string | null;
  readonly methodCode: string | null;
  readonly methodName: string | null;
  readonly procurementGroup: string | null;
  readonly bidReference: string | null;
  readonly title: string | null;
  readonly contactEmail: string | null;
  /** The notice body as plain text (block breaks as newlines); empty when unpublished. */
  readonly bodyText: string;
  readonly country: string | null;
  readonly url: string | null;
}

export type BidderRole = 'awarded' | 'evaluated' | 'rejected';

export interface RadarBidder {
  readonly role: BidderRole;
  readonly name: string;
  readonly country: string | null;
  /** The evaluated price where published, else the read-out one. */
  readonly price: number | null;
  readonly currency: string | null;
  readonly rejectionReason: string | null;
  readonly jvMembers: readonly string[];
}

/** A contract award notice with its parsed bidder lists. */
export interface RadarAward {
  readonly notice: RadarNotice;
  readonly currency: string | null;
  readonly bidOpeningPrice: number | null;
  readonly evaluatedPrice: number | null;
  readonly contractPrice: number | null;
  readonly awardDate: string | null;
  readonly bidders: readonly RadarBidder[];
}

export interface RadarProject {
  readonly id: string;
  readonly name: string | null;
  readonly country: string | null;
  readonly implementingAgency: string | null;
  readonly teamLead: string | null;
  readonly approvalDate: string | null;
  readonly closingDate: string | null;
}

/** A case in the Inspection Panel's register. */
export interface PanelCase {
  readonly id: string;
  readonly title: string;
  /** The country the Panel's case list gives (World Bank spelling); null when it gives none. */
  readonly country: string | null;
  readonly year: number | null;
  readonly stage: string | null;
  readonly url: string;
  readonly projectIds: readonly string[];
}

/** A document of the project the Bank's Documents & Reports types as an Inspection Panel one. */
export interface PanelDocument {
  readonly id: string;
  readonly title: string | null;
  readonly docType: string;
  readonly docDate: string | null;
  readonly url: string | null;
}

/** A cost estimate the World Bank publishes on a notice (`bid_estimate_amount`). */
export interface NoticeEstimate {
  readonly amount: number;
  readonly currency: string;
}

/** A stored reference rate: US dollars per unit of a currency, and the day it was published for. */
export interface FxRate {
  readonly usdPerUnit: number;
  /** `YYYY-MM-DD`: may lie before or after the day asked for. */
  readonly date: string;
}

/** A share among a country's World Bank awards, and how many awards it rests on. */
export interface PeerShare {
  readonly share: number;
  readonly sample: number;
}

export interface RadarPeers {
  /** Keyed by country; the World Bank's own baseline per country (Fazekas: it varies by 21 points). */
  readonly singleBidShareByCountry: ReadonlyMap<string, PeerShare>;
  /**
   * Keyed by country: price-based awards that rejected three in five of four
   * or more bids (Uzbekistan 22%, Tajikistan 6% in November 2026).
   */
  readonly massRejectionShareByCountry: ReadonlyMap<string, PeerShare>;
}

export interface RadarInput {
  /** `YYYY-MM-DD`: the day the radar runs, passed in so a long-running worker never freezes it. */
  readonly today: string;
  readonly notice: RadarNotice;
  readonly project: RadarProject | null;
  /** Every notice of the project, this one included; empty without a project. */
  readonly projectNotices: readonly RadarNotice[];
  /** Every award notice of the project with its bidders. */
  readonly projectAwards: readonly RadarAward[];
  /** This notice's own award when it is one, else null. */
  readonly ownAward: RadarAward | null;
  readonly sanctions: {
    readonly entries: readonly PreparedSanction[];
    /** When the stored list was fetched; null before the first refresh. */
    readonly fetchedAt: string | null;
  };
  /** Parsed ISRs, newest first; null when the project has none disclosed. */
  readonly isrReports: readonly IsrReport[] | null;
  /** The Inspection Panel's whole case register; null when it has never been fetched. */
  readonly panelCases: readonly PanelCase[] | null;
  /** The project's Inspection Panel documents among its Documents & Reports listing. */
  readonly panelDocuments: readonly PanelDocument[];
  readonly estimates: ReadonlyMap<string, NoticeEstimate>;
  /**
   * The rate of an upper-case `currency` nearest `date` (the latest on or
   * before it, else the earliest after it), with the day it is for, so a
   * comparison can refuse a rate too far away; null without any rate.
   */
  readonly usdRate: (currency: string, date: string) => FxRate | null;
  readonly peers: RadarPeers;
}
