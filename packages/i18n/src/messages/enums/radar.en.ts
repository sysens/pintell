import type {
  RadarBasis,
  RadarCode,
  RadarConfidence,
  RadarEvidenceKind,
  RadarReason,
  RadarScope,
  RadarSeverity,
} from '@pintell/contracts';

interface RadarEnumLabels {
  readonly radarCode: Readonly<Record<RadarCode, string>>;
  readonly radarCodeHint: Readonly<Record<RadarCode, string>>;
  readonly radarReason: Readonly<Record<RadarReason, string>>;
  readonly radarSeverity: Readonly<Record<RadarSeverity, string>>;
  readonly radarConfidence: Readonly<Record<RadarConfidence, string>>;
  readonly radarScope: Readonly<Record<RadarScope, string>>;
  readonly radarBasis: Readonly<Record<RadarBasis, string>>;
  readonly radarEvidenceKind: Readonly<Record<RadarEvidenceKind, string>>;
}

/**
 * The tender risk radar (docs/RADAR.md): each check's name, what it compares
 * and on what basis, and why one did not run. Neutral by design: a signal is
 * a question to ask before bidding, never a finding of wrongdoing.
 */
export const radarEnumsEn = {
  radarCode: {
    submission_period: 'Submission period',
    deadline_text: 'Deadline in the notice text',
    reference_text: 'Reference in the notice text',
    contact_email_text: 'Contact e-mail in the notice text',
    webmail_contact: 'Contact on a free webmail address',
    amendment: 'Amendment in the notice',
    retender: 'Advertised before',
    restrictive_criteria: 'Possibly narrowing criteria',
    regulations_edition: 'Edition of the Procurement Regulations',
    single_bid: 'Single bid',
    lowest_bid_not_awarded: 'Lower evaluated bid not awarded',
    price_above_evaluated: 'Signed above the evaluated price',
    price_above_estimate: 'Winning bid above the estimate',
    mass_rejection: 'Most bids rejected',
    sanctioned_participant: 'Bidder on a debarment list',
    direct_selection: 'Direct selection',
    supplier_concentration: 'Who wins at this buyer',
    direct_selection_share: 'Share of direct selection',
    single_bid_share: 'Share of single bids',
    short_submission_share: 'Short EOI periods',
    mass_rejection_share: 'Awards rejecting most bids',
    retender_frequency: 'Packages advertised again',
    sanctioned_participants: 'Debarred firms in past tenders',
    award_anomalies: 'Anomalies in past awards',
    isr_rating: 'Project ratings',
    disbursement_lag: 'Disbursement against time',
    closing_extension: 'Closing date extended',
    cancellation: 'Financing cancelled',
    idle_financing: 'Financing line not disbursing',
    team_lead_change: 'Bank team leader changed',
    inspection_panel: 'Inspection Panel case',
  },
  radarCodeHint: {
    submission_period:
      'A firm’s expression of interest needs at least 10 business days (Regulations, Annex XII 7.1 e), an international RFB at least 30 (5.36). Weekends and the borrower’s public holidays are left out where Pintell holds its calendar (Uzbekistan, Kazakhstan, Kyrgyz Republic, Tajikistan); elsewhere only weekends, so a holiday makes the real period shorter.',
    deadline_text:
      'The deadline printed in the notice against the deadline field the Bank publishes.',
    reference_text: 'The reference printed in the notice against the Bank’s reference field.',
    contact_email_text: 'The e-mail printed in the notice against the Bank’s contact field.',
    webmail_contact:
      'Questions or submissions sent to a free webmail account instead of the agency’s own domain, in this notice or the buyer’s others.',
    amendment:
      'The notice says it was amended or its deadline extended. The Bank republishes an amendment in place.',
    retender:
      'The buyer’s same package number advertised again without an award in between, and whether the method was reduced.',
    restrictive_criteria:
      'Shortlisting criteria that can narrow competition: long experience, one country only, a local licence, a floor on turnover or assets. A person judges them. On a bid invitation or an award, the buyer’s last five requests for expressions of interest are read.',
    regulations_edition:
      'The notice cites an older edition of the Procurement Regulations than the buyer cited before, or than the 7th (September 2025) once it was out.',
    single_bid: 'One bid or proposal in a competitive method, graded by contract size.',
    lowest_bid_not_awarded:
      'A lower evaluated bid than the winner’s, printed without a rejection reason (Regulations 5.59–5.61).',
    price_above_evaluated: 'The signed contract price against the winner’s evaluated price.',
    price_above_estimate: 'The winning bid more than 20% above the published cost estimate (5.61).',
    mass_rejection: 'Three in five of four or more bids rejected in a price-based method.',
    sanctioned_participant:
      'A bidder or joint-venture member of this award on the debarment list on the award date.',
    direct_selection:
      'A contract over US$ 100,000 awarded without competition (6.8–6.9, 7.13–7.14).',
    supplier_concentration:
      'A firm holding over 40% of the buyer’s awarded value across three or more contracts. Repeat winners alone are common.',
    direct_selection_share: 'More than 30% of the buyer’s awards made without competition.',
    single_bid_share:
      'The buyer’s share of single bids against the same country’s World Bank awards.',
    short_submission_share:
      'How often the buyer gives firms less than 10 business days for an expression of interest.',
    mass_rejection_share:
      'How often the buyer rejects most bids, against the same country’s World Bank awards.',
    retender_frequency:
      'How often the buyer advertises a package again, over the last three years.',
    sanctioned_participants:
      'Firms on the debarment list among the bidders of the project’s past tenders.',
    award_anomalies:
      'The award checks run over the project’s past awards; the most serious are shown.',
    isr_rating:
      'The objective and implementation ratings of the latest Implementation Status and Results Report, against the one before.',
    disbursement_lag:
      'Money disbursed on each live financing line against the time gone to its closing date.',
    closing_extension: 'Closing dates moved past the original ones, from the report’s key dates.',
    cancellation: 'Part of a live financing line cancelled.',
    idle_financing: 'An effective line, a year or more old, with less than 5% disbursed.',
    team_lead_change: 'The Bank’s task team leader named in the reports changed.',
    inspection_panel:
      'A request to the World Bank Inspection Panel that names this project, or a Panel document in the Bank’s listing of its documents; the country’s other cases as context.',
  },
  radarReason: {
    not_world_bank: 'The radar covers World Bank notices only.',
    not_opportunity: 'Applies to open opportunities only.',
    not_award: 'Applies to award notices only.',
    no_publication_date: 'The notice has no publication date.',
    no_deadline: 'The notice has no deadline.',
    amended_publication_date:
      'The notice was amended without restating its first publication date.',
    individual_consultant: 'Individual consultants have no minimum period.',
    no_reoi: 'The buyer has published no request for expressions of interest to read.',
    no_rule_for_method: 'The Regulations set no minimum for this method.',
    no_body_text: 'The notice has no text to read.',
    no_contact_email: 'No contact e-mail is published.',
    no_reference: 'No reference is published.',
    no_award: 'No award has been published yet.',
    non_competitive_method: 'The method is not competitive.',
    not_price_based: 'The method does not decide on price.',
    currency_mismatch: 'The prices are in different currencies.',
    inconsistent_prices: 'The published prices contradict each other.',
    no_prices: 'No prices are published.',
    no_estimate: 'No cost estimate is published.',
    too_few_bidders: 'Too few bids to judge.',
    no_sanctions_list: 'The debarment list is not loaded.',
    stale_sanctions_list: 'The debarment list is out of date.',
    no_project: 'The notice names no project.',
    too_few_awards: 'Too few awards to judge a habit.',
    too_few_notices: 'Too few notices to judge a habit.',
    no_isr: 'No Implementation Status and Results Report found.',
    isr_unparsed: 'The report could not be read.',
    no_disbursement_table: 'The report has no disbursement table.',
    no_key_dates: 'The report gives no key dates for some or all of its financing lines.',
    no_ratings: 'The report has no ratings.',
    no_team_lead_history: 'Too few reports to compare team leaders.',
    no_panel_data: 'Inspection Panel data is not loaded.',
    no_fx_rate: 'No exchange rate for the currency.',
    no_fx_rate_on_date:
      'The prices are in different currencies, and no exchange rate within a week of the award date is stored.',
  },
  radarSeverity: { high: 'High', medium: 'Medium', low: 'Low', info: 'Context' },
  radarConfidence: {
    verified: 'Printed in the source',
    inferred: 'Drawn from the record',
    human_check: 'Needs a person’s check',
  },
  radarScope: {
    notice: 'This notice',
    award: 'This award',
    buyer: 'The buyer’s record',
    project: 'The project’s health',
  },
  radarBasis: { rule: 'Bank rule', peer: 'Against peers', fact: 'Published facts' },
  radarEvidenceKind: {
    notice_text: 'Notice text',
    notice_fields: 'Notice fields',
    award_text: 'Award notice',
    isr: 'Implementation report',
    sanctions_list: 'Debarment list',
    panel_case: 'Inspection Panel',
    computed: 'Computed from notices',
  },
} as const satisfies RadarEnumLabels;
