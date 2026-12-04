import type { RadarCode } from '@pintell/contracts';

/**
 * Why a signal has its level: each check's thresholds, as the radar's own
 * rules set them (packages/domain/src/radar). Kept apart from the check
 * names so a change of threshold touches only this file and its translations.
 */
const levelsEn = {
  submission_period:
    'Expression of interest: high at 5 business days or fewer, medium at 6–7, low at 8–9. International RFB: high under 15, medium at 15–24, low at 25–29.',
  deadline_text:
    'High when the text gives an earlier date than the field, medium when a later one; low when only the time differs, or when the field gives a time and the text none.',
  reference_text: 'Low whenever the two references differ.',
  contact_email_text: 'Medium whenever the two addresses differ.',
  webmail_contact:
    'In this notice: medium when it sends submissions or documents to that address, low otherwise. In the buyer’s other notices: low, medium when one of them asks for submissions there.',
  amendment: 'Always context: it says the notice changed, not that anything is wrong.',
  retender:
    'Medium when the new round uses a less competitive method (QCBS to CQS, say), low when the method changed otherwise, context when it is the same.',
  restrictive_criteria:
    'Low for one kind of narrowing criterion, medium for two kinds or more in the same request for expressions of interest. On a bid invitation or an award, the buyer’s last five requests are read, each graded on its own. A person judges them.',
  regulations_edition:
    'Low when the notice cites the pre-2016 Guidelines on a project approved under the Regulations; context when it cites an older edition than the buyer cited before or, published from September 2025, one older than the 7th.',
  single_bid:
    'Medium from US$ 1 million, low from US$ 100,000, context below that; low when the amount cannot be converted to dollars.',
  lowest_bid_not_awarded:
    'Medium when the winner’s price is 20% or more above the lower bid, low below that.',
  price_above_evaluated:
    'Signals above 5%: high from 25%, medium from 10%, low below. An uplift the size of VAT, or the same as on other contracts, is low; an exact multiple of the price is context.',
  price_above_estimate: 'Signals above 20% over the estimate: medium from 50%, low below.',
  mass_rejection:
    'Signals when 60% or more of four or more bids are rejected: medium from 80%, low below.',
  sanctioned_participant:
    'High for a winner debarred on the award date by a listing that bars Bank tenders, medium for an evaluated bidder, low for a rejected one. One level lower when the listing names another country; low for any other listing or a similar name, the same core name once words like Group, Holding or A.Ş. are set aside included.',
  direct_selection:
    'Signals above US$ 100,000: medium from US$ 1 million, low below. A UN agency is context.',
  supplier_concentration:
    'Medium when one firm, its spellings joined (Grup and Group, with or without A.Ş.), holds over 40% of the awarded value across three or more contracts; other repeat winners are context.',
  direct_selection_share: 'Signals above 30% of the buyer’s awards: high from 50%, medium below.',
  single_bid_share:
    'Medium when 40% or more of at least 8 competitive awards drew one bid, and that is 15 points and one and a half times above the country’s share.',
  short_submission_share:
    'Signals when 30% or more of at least 5 expressions of interest were short: high from 50%, medium below.',
  mass_rejection_share:
    'Medium when 20% or more of at least 5 price-based awards rejected most bids, 15 points and one and a half times above the country; low at 30% or more where the country has too few awards to compare.',
  retender_frequency:
    'Medium when a package came back with a less competitive method; low for three or more packages advertised again in three years, at least one in ten of the buyer’s notices; context otherwise.',
  sanctioned_participants:
    'As for one award: high for a debarred winner, medium for an evaluated bidder, low for a rejected one, one level lower for a listing in another country; a similar name is low.',
  award_anomalies: 'The level of the most serious finding among the project’s past awards.',
  isr_rating:
    'High when a rating fell to Moderately Unsatisfactory or worse; medium when it fell but stayed above, or was already that low.',
  disbursement_lag:
    'For a line under 60% of the pace its time implies: high below 50% disbursed with 18 months or less to closing, medium below 60% with 24 months or less.',
  closing_extension:
    'High when a line’s closing date moved twice or by 24 months or more; medium for any other extension.',
  cancellation: 'High when 20% or more of a line is cancelled, medium from 5%, low below.',
  idle_financing:
    'For a line effective 12 months or more with under 5% disbursed: high when it is 25% or more of the financing, medium below.',
  team_lead_change: 'Always context: a person judges what the change means.',
  inspection_panel:
    'Medium when a case names the project by its id, or by its name in the same country (a person confirms that one), or when the Bank lists an Inspection Panel document for it; the country’s other cases are context.',
} as const satisfies Readonly<Record<RadarCode, string>>;

export const tenderRadarLevelsEn = { radarLevels: levelsEn } as const;
