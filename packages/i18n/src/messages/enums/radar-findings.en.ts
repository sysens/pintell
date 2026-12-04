import type { RadarFindingKind } from '@pintell/contracts';

interface RadarFindingLabels {
  readonly radarFinding: Readonly<Record<RadarFindingKind, string>>;
}

/**
 * One sentence per finding, filled from its facts (apps/web formats them:
 * money with its currency, shares as percentages, dates as published). A
 * missing fact arrives as "—"; yes/no facts arrive as `true`, `false` or `null`.
 */
export const radarFindingEnumsEn = {
  radarFinding: {
    submission_period_short:
      'Published {published}, due {deadline}: {businessDays, plural, one {# business day} other {# business days}} against a minimum of {minimum}. {holidaysCounted, select, true {{holidays, plural, =0 {No public holiday of {country} falls in the period.} one {# public holiday of {country} left out.} other {# public holidays of {country} left out.}}} other {Public holidays are not counted: Pintell has no holiday calendar of {country} for these dates.}}{holidaysPending, select, true { Not dated yet, so not left out: {pendingHolidays}.} other {}}',
    submission_period_typo:
      'Published and due on the same day ({deadline}): most likely a date entry error. Check the deadline in the text.',
    deadline_date_differs: 'The notice text gives {text}; the Bank’s deadline field gives {field}.',
    deadline_time_differs:
      'The time differs: the notice text gives {text}; the Bank’s field gives {field}.',
    reference_differs: 'The notice text prints {text}; the Bank’s reference field is {field}.',
    contact_email_differs: 'The notice text gives {text}; the Bank’s contact field gives {field}.',
    deadline_time_not_stated:
      'The Bank’s field gives {field}; the notice text gives {text} with no time.',
    webmail_contact: '{email} is a free webmail address, not the agency’s own domain.',
    webmail_contact_buyer:
      'Other notices of this buyer gave a free webmail address: {emails} (notices: {notices}, latest {latest}). Confirm the address with the agency, and send nothing to one this notice does not give.',
    amended_in_place: 'The text says “{marker}”. Deadline in the text: {deadline}.',
    retender_method_change:
      'Advertised {rounds} times ({first} to {last}) with methods {methods}: competition was reduced on the way.',
    retender_same_method: 'Advertised {rounds} times ({first} to {last}), methods {methods}.',
    criteria_long_experience: 'Asks for long experience: “{criterion}”.',
    criteria_many_similar: 'Asks for many similar assignments: “{criterion}”.',
    criteria_country_experience: 'Asks for experience in one country only: “{criterion}”.',
    criteria_local_licence: 'Asks for a local licence or registration: “{criterion}”.',
    criteria_turnover: 'Sets a financial floor: “{criterion}”.',
    criteria_buyer_reoi:
      'The buyer’s request for expressions of interest {notice} ({noticeDate}) asks: “{criterion}”.',
    regulations_older_edition:
      '{cited, select, Guidelines {Cites the Procurement Guidelines that came before the 2016 Regulations.} other {Cites edition {cited} of the Regulations; the buyer cited edition {newer} on {newerDate} ({newerNotice}).}}',
    regulations_superseded_edition:
      'Published {published}, the notice cites edition {cited} of the Regulations; the 7th (September 2025) is the current one. Right if the Legal Agreement fixes the older edition: its paragraph numbers can differ from the 7th’s.',
    single_bid: 'One bid: {winner} ({method}), {usd}.',
    lowest_bid_not_awarded:
      '{lowest} was evaluated at {lowestPrice}; the winner {winner} at {winnerPrice}, {gap} more. {lowest} is not listed as rejected.',
    price_above_evaluated:
      'Evaluated at {evaluated}, signed at {signed}: {uplift} more. {converted, select, true {In US dollars at the rates of {rateDate}; the notice prints {evaluatedPrinted} and {signedPrinted}.} other {}}',
    price_above_evaluated_tax:
      'Signed {uplift} above the evaluated price ({evaluated} → {signed}): the size of a tax rate, or the same rise as on other awards here. Most likely tax left out of the evaluation. {converted, select, true {In US dollars at the rates of {rateDate}; the notice prints {evaluatedPrinted} and {signedPrinted}.} other {}}',
    price_above_evaluated_multiple:
      'The notice prints the signed price as exactly {multiple} times the evaluated one ({evaluated} → {signed}). Most likely a recording error: check the contract. {converted, select, true {In US dollars at the rates of {rateDate}; the notice prints {evaluatedPrinted} and {signedPrinted}.} other {}}',
    price_above_estimate:
      '{priceKind, select, evaluated {Evaluated bid} other {Signed price}} {price} against an estimate of {estimate}: {over} above. {converted, select, true {In US dollars at the rates of {rateDate}; the notice prints {pricePrinted}, the estimate {estimatePrinted}.} other {}}',
    mass_rejection: '{rejected} of {bids} bids rejected. Reasons given: {reasons}.',
    sanctioned_name_match:
      '{participant} ({role}) matches “{listed}”, sanctioned by {sanctionedBy} ({period}). {debarredOnDate, select, true {Listed on the award date.} other {Not listed on the award date.}} {barsBankTenders, select, true {} other {Whether this bars Bank tenders is not established.}}',
    sanctioned_name_similar:
      '{participant} ({role}) resembles “{listed}”, sanctioned by {sanctionedBy}. A person must confirm it is the same firm.',
    direct_selection_large: '{winner} selected directly ({method}) for {usd}.',
    direct_selection_un_agency:
      '{winner}, a UN agency, selected directly ({method}) for {usd}: a case the Regulations allow.',
    supplier_concentration:
      '{firm} won {wins} contracts worth {usd}: {share} of the buyer’s awarded value.',
    incumbent:
      '{firm} won {wins} contracts here, {share} of the value. Repeat winners are common: this is context.',
    direct_selection_share: '{direct} of {awards} awards made without competition ({share}).',
    single_bid_share:
      '{single} of {awards} competitive awards had a single bid ({share}); across the country’s World Bank awards, {peerShare}.',
    short_submission_share:
      '{short} of {checked} expressions of interest gave less than 10 business days ({share}).',
    mass_rejection_share:
      '{mass} of {awards} price-based awards rejected most bids ({share}); across the country, {peerShare}.',
    retender_frequency:
      '{families} packages advertised again since {since}, among {advertised} notices ({share}); method reduced on {dropped}.',
    isr_rating_downgrade:
      '{rating, select, pdo {The objective rating} other {The implementation rating}} fell from {previous} to {current} (report {sequence}, {archivedOn}).',
    isr_rating_unsatisfactory:
      '{rating, select, pdo {The objective rating} other {The implementation rating}} is {current} (report {sequence}, {archivedOn}).',
    disbursement_lag:
      '{loan}: {percent} of {revised} disbursed with {elapsed} of the time gone; closes {closing}, {monthsLeft, plural, one {# month} other {# months}} left.',
    closing_extension:
      '{loan}: closing moved from {original} to {revised}, {months, plural, one {# month} other {# months}} later ({restructurings} restructurings; revised closing dates in the reports read: {extensions}).',
    cancellation: '{loan}: {cancelled} of {original} cancelled ({share}).',
    idle_financing:
      '{loan}: {percent} of {revised} disbursed ({share} of the project’s financing), effective since {effective}.',
    team_lead_change:
      'Team leader {previous} (report of {previousIsr}) is now {current} (report of {currentIsr}).',
    inspection_panel_case:
      'Case “{case}” ({year}), stage: {stage}.{matchedBy, select, name { Found by the project’s name in {country}: confirm it is this project.} other {}}',
    inspection_panel_document: 'The Bank lists a “{docType}” for this project ({date}): {title}.',
    inspection_panel_country:
      '{cases, plural, one {# other Inspection Panel case} other {# other Inspection Panel cases}} in {country}, none naming this project; the latest is “{latest}” ({latestYear}). Context, not risk.',
  },
} as const satisfies RadarFindingLabels;
