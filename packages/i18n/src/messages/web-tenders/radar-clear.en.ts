import type { RadarCode } from '@pintell/contracts';

/**
 * What a check that found nothing read, filled from its `checked` facts
 * (docs/RADAR.md): a clear result names its own coverage, never "all fine".
 */
const clearEn = {
  submission_period:
    '{businessDays} business days from {published} to {deadline}, against a minimum of {minimum}.',
  deadline_text: 'The text and the deadline field agree: {textDate}.',
  reference_text: 'The text prints no reference that differs from {reference}.',
  contact_email_text: 'The text gives no address that contradicts {email}.',
  webmail_contact:
    '{emails, plural, one {# contact address read} other {# contact addresses read}}; none on free webmail, nor in the buyer’s other notices.',
  amendment: 'The notice text names no amendment or extension.',
  retender:
    'No earlier notice of this package, under its number or one the buyer numbered on (…-3 → -4, …-002 → …-002/1) under the same title, without an award in between.',
  restrictive_criteria:
    'No narrowing criterion found in the requests for expressions of interest read.',
  regulations_edition: 'Edition cited: {edition}; not older than the buyer cited before.',
  single_bid: '{bids, plural, one {# bid} other {# distinct bids}} in a competitive method.',
  lowest_bid_not_awarded:
    '{evaluated, plural, =0 {No other evaluated bid to compare.} one {# other evaluated bid, none lower than the winner’s.} other {# other evaluated bids, none lower than the winner’s.}}',
  price_above_evaluated: 'Signed at {signed} against {evaluated} evaluated: within 5%.',
  price_above_estimate: '{price} against an estimate of {estimate}: within 20%.',
  mass_rejection: '{rejected} of {bids} bids rejected.',
  sanctioned_participant:
    '{participants, plural, one {# bidder or member} other {# bidders and members}} checked against {listEntries} listings; no name matched.{listedFromCountry, select, null {} other { Listings from the notice’s country: {listedFromCountry}.}}',
  direct_selection: '{usd}: under the US$ 100,000 threshold.',
  supplier_concentration:
    '{awards, plural, one {# priced award} other {# priced awards}} to {firms} firms; no firm won twice.',
  direct_selection_share: '{direct} of {awards} awards made without competition ({share}).',
  single_bid_share:
    '{single} of {awards} competitive awards drew one bid ({share}; in the country {peerShare}).',
  short_submission_share:
    '{short} of {checked} expressions of interest had a short period ({share}).',
  mass_rejection_share: '{mass} of {awards} price-based awards rejected most bids ({share}).',
  retender_frequency: 'No package advertised again since {since}, among {advertised} notices.',
  sanctioned_participants:
    'Bidders and members of {awards} past awards checked ({participants}); no name matched.{listedFromCountry, select, null {} other { Listings from the project’s country: {listedFromCountry}.}}',
  award_anomalies: 'The award checks ran over {awards} past awards; none was flagged.',
  isr_rating:
    'Report no. {sequence} of {archivedOn}: no rating fell, none Moderately Unsatisfactory or worse.',
  disbursement_lag:
    '{lines, plural, one {# financing line} other {# financing lines}} in the latest report; none behind its time.',
  closing_extension:
    '{lines, plural, one {# financing line} other {# financing lines}} in the latest report; no closing date moved.',
  cancellation:
    '{lines, plural, one {# financing line} other {# financing lines}} in the latest report; none partly cancelled.',
  idle_financing:
    '{lines, plural, one {# financing line} other {# financing lines}} in the latest report; none a year old with under 5% disbursed.',
  team_lead_change: 'No change across {reports} reports; the latest names {leaders}.',
  inspection_panel:
    'None of the Inspection Panel’s {cases} cases names {project} or its country, and the Bank lists no Panel document for it.',
} as const satisfies Readonly<Record<RadarCode, string>>;

export const tenderRadarClearEn = { radarClear: clearEn } as const;
