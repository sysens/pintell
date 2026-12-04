/**
 * The World Bank rules radars measure against, quoted verbatim from the
 * Procurement Regulations for IPF Borrowers, 7th edition (September 2025).
 * Paragraph numbers are that edition's: the 2017–2023 editions number the
 * rejection paragraphs one lower (5.58 for 5.59, 5.59 for 5.60), and a
 * project's Legal Agreement can fix an older edition. The quotes are source
 * text, shown as such, so they are not translated.
 */
export interface RegulationRule {
  readonly id: string;
  readonly paragraph: string;
  readonly quote: string;
  /** Exact substrings of `quote` that carry the rule. */
  readonly highlights: readonly string[];
}

export const REGULATIONS_TITLE =
  'Procurement Regulations for IPF Borrowers, 7th edition (September 2025)';
/** The edition the paragraph numbers below are from. */
export const REGULATIONS_EDITION = 7;
export const REGULATIONS_URL =
  'https://thedocs.worldbank.org/en/doc/c84273d1b230aeb2b0b8134de5dc8cd7-0290012025/original/Procurement-Regulations-7th-Edition-Sep-2025.pdf';

/** Annex I definition the business-day counts follow. */
export const BUSINESS_DAY_DEFINITION =
  "Any day that is an official working day of the Borrower. It excludes the Borrower's official public holidays.";

export const REGULATION_RULES = {
  eoiPeriod: {
    id: 'eoiPeriod',
    paragraph: 'Annex XII, para 7.1 e.',
    quote:
      'e. Submission of Expressions of Interests: give firms sufficient time to respond to the REoI, normally no less than 10 Business Days.',
    highlights: ['normally no less than 10 Business Days'],
  },
  bidPeriod: {
    id: 'bidPeriod',
    paragraph: 'Section V, para 5.36',
    quote:
      'The minimum period allowed for preparation of Bids/ Proposals shall be thirty (30) Business Days for open international competitive procurement, unless otherwise agreed with the Bank.',
    highlights: ['thirty (30) Business Days for open international competitive procurement'],
  },
  shortlisting: {
    id: 'shortlisting',
    paragraph: 'Annex XII, para 7.1 f.',
    quote:
      'f. Shortlisting: assess the expressions of interest to determine the Shortlist. The criteria to be used for short listing may normally include: core business and years in business, relevant experience, technical and managerial capability of the firm. Key personnel are not evaluated at this stage.',
    highlights: [
      'core business and years in business, relevant experience, technical and managerial capability of the firm',
      'Key personnel are not evaluated at this stage',
    ],
  },
  rejectAll: {
    id: 'rejectAll',
    paragraph: 'Section V, paras 5.59 and 5.61',
    quote:
      "5.59 Rejection of all Bids/Proposals is justified (for contracts subject to prior review, with the Bank's no-objection), when: a. effective competition is lacking; b. all Bids or Proposals are not substantially responsive to the requirements of the Procurement Documents; c. the Bids'/Proposals' prices are substantially higher than the updated cost estimate or available budget; or d. none of the technical Proposals meets the minimum technical qualifying score. 5.61 If the Borrower rejects all Bids/Proposals, the Borrower shall review the causes justifying the rejection of all Bids/Proposals and make appropriate revisions to the PPSD, and Request for Bids/Request for Proposals document before requesting new Bids/Proposals.",
    highlights: [
      'Rejection of all Bids/Proposals is justified',
      'shall review the causes justifying the rejection',
    ],
  },
  singleBid: {
    id: 'singleBid',
    paragraph: 'Section V, para 5.60',
    quote:
      '5.60 Lack of competition shall not be determined solely on the basis of the number of Bidders/ Proposers. Even when only one Bid/Proposal is submitted, the process may be considered valid, if: a. the procurement was satisfactorily advertised; b. the qualification criteria were not unduly restrictive; and c. prices are reasonable in comparison to market values.',
    highlights: [
      'the procurement was satisfactorily advertised',
      'the qualification criteria were not unduly restrictive',
      'prices are reasonable in comparison to market values',
    ],
  },
  overEstimate: {
    id: 'overEstimate',
    paragraph: 'Section V, para 5.61',
    quote:
      "If the Most Advantageous Bid/Proposal exceeds the Borrower's updated cost estimates by a substantial margin, the Borrower shall analyze the causes for the discrepancy and consider requesting new Bids/ Proposals.",
    highlights: ["exceeds the Borrower's updated cost estimates by a substantial margin"],
  },
  mostAdvantageous: {
    id: 'mostAdvantageous',
    paragraph: 'Section V, para 5.70',
    quote:
      '5.70 When Rated Criteria are not used (e.g. pharmaceuticals, vaccines, commodities), the Most Advantageous Bid/Proposal is the Bid/Proposal of the Bidder/Proposer that meets the qualification criteria and whose Bid/Proposal has been determined to be: a. substantially responsive to the Request for Bids/Request for Proposals document; and b. the lowest evaluated cost.',
    highlights: ['meets the qualification criteria', 'the lowest evaluated cost'],
  },
  directSelection: {
    id: 'directSelection',
    paragraph: 'Section VI, para 6.8; Section VII, para 7.13',
    quote:
      '6.8 Proportional, fit-for-purpose, and VfM considerations may require a direct selection approach: that is, approaching and negotiating with only one firm. This selection method may be appropriate when there is only one suitable firm or there is justification to use a preferred firm.',
    highlights: ['only one suitable firm', 'justification to use a preferred firm'],
  },
  sanctions: {
    id: 'sanctions',
    paragraph: 'Annex II, para 11.1 a.',
    quote:
      'When conducting key stages of the procurement process, and as a minimum during the evaluation of Bids/Proposals, the Borrower shall check: a. the eligibility of Bidders/Proposers/Consultants from the lists of firms and individuals debarred or suspended by the Bank',
    highlights: ['as a minimum during the evaluation of Bids/Proposals, the Borrower shall check'],
  },
  awardNotice: {
    id: 'awardNotice',
    paragraph: 'Section V, para 5.94 c.–d.',
    quote:
      'c. names of all Bidders/Proposers/Consultants that submitted Bids/Proposals, and their Bid/ Proposal prices as read out at Bid/Proposal opening, and as evaluated; d. names of all Bidders/Proposers/Consultants whose Bids/Proposals were rejected either as nonresponsive or as not meeting qualification criteria, or were not evaluated, with the reasons therefor',
    highlights: ['names of all Bidders/Proposers/Consultants that submitted Bids/Proposals'],
  },
} as const satisfies Readonly<Record<string, RegulationRule>>;
