import type { RadarCode } from '@pintell/contracts';

/**
 * What to ask the buyer about each radar check that raised a signal
 * (docs/RADAR.md): a question, never an accusation — the radar's findings are
 * published facts that do not prove wrongdoing.
 */
const questionEn = {
  submission_period:
    'Why is the submission period shorter than the Bank’s minimum, and will the buyer extend it?',
  deadline_text:
    'Which deadline is binding: the one in the notice text or the one in the Bank’s field?',
  reference_text: 'Which reference number should the submission quote?',
  contact_email_text: 'Which e-mail address should questions and the submission go to?',
  webmail_contact: 'Is the free webmail address the agency’s official channel for this tender?',
  amendment: 'What did the amendment change, and does the deadline still hold?',
  retender: 'Why is this package advertised again, and what changed since the last round?',
  restrictive_criteria:
    'Does the assignment need these criteria, and would the buyer accept equivalent experience?',
  regulations_edition: 'Which edition of the Bank’s procurement rules governs this selection?',
  single_bid:
    'Why did the award draw a single bid, and what is the buyer doing to widen competition?',
  lowest_bid_not_awarded: 'Why was the lower evaluated bid not awarded, and how were bids ranked?',
  price_above_evaluated: 'Why was the contract signed above the evaluated price?',
  price_above_estimate:
    'Why did the award exceed the buyer’s own estimate, and is this tender’s budget realistic?',
  mass_rejection: 'Why were most bids rejected, and which requirements did they miss?',
  sanctioned_participant:
    'How did the buyer check bidders against the debarment lists, and how was the listed firm handled?',
  direct_selection: 'Why was this contract awarded by direct selection rather than competition?',
  supplier_concentration:
    'Does one firm win most of this buyer’s contracts, and is this tender genuinely open to others?',
  direct_selection_share: 'Why does this buyer award so many contracts without competition?',
  single_bid_share: 'Why do so many of this buyer’s tenders draw a single bid?',
  short_submission_share:
    'Why does this buyer often allow less time than the Bank’s minimum to respond?',
  mass_rejection_share: 'Why does this buyer reject so many bids?',
  retender_frequency: 'Why does this buyer advertise packages again so often?',
  sanctioned_participants: 'How has this buyer handled debarred firms in its past awards?',
  award_anomalies: 'What explains the irregularities in this buyer’s past awards?',
  isr_rating: 'How is the project answering the fall in its implementation rating?',
  disbursement_lag: 'Is the project’s financing on track to pay this contract to the end?',
  closing_extension: 'Will the project still be open long enough for this contract to finish?',
  cancellation: 'Does the cancelled financing touch the budget for this contract?',
  idle_financing: 'Why has the project disbursed so little, and is this contract funded?',
  team_lead_change: 'Has the Bank’s task team changed, and does that move the timetable?',
  inspection_panel:
    'Does the Inspection Panel case concern the part of the project this contract serves?',
} as const satisfies Readonly<Record<RadarCode, string>>;

/**
 * The radar's part of the decision card: its high and medium signals as
 * questions for the buyer, and what a radar that did not run means — never
 * "no risk".
 */
export const decisionRadarEn = {
  title: 'Questions for the buyer',
  lead: 'The risk radar raised these from published data. Each is a question to put to the buyer before you bid, not a finding of wrongdoing.',
  advice:
    'Every gate and minimum criterion we could read is met, but the risk radar raised questions about this procurement. Put them to the buyer before you submit.',
  none: 'The risk radar checked this tender and raised nothing high or medium.',
  minor:
    '{count, plural, one {# lower-level signal is} other {# lower-level signals are}} in the “Risk signals” block.',
  notChecked:
    '{count, plural, one {# check} other {# checks}} could not run for missing data, so they are not counted as clean.',
  projectPending:
    'The buyer’s record and the project’s health are not checked under the current rules yet, so they are missing here, not clean.',
  pending:
    'The risk radar has not checked this tender under its current rules yet. That is not a clean result: look again later.',
  unsupported:
    'The risk radar covers World Bank tenders only, so this tender was not checked for risk signals.',
  unread: 'The risk radar could not be read just now, so its signals are not part of this advice.',
  evidence: 'Evidence and sources in the “Risk signals” block',
  question: questionEn,
} as const;
