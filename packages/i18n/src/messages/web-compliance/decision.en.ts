import type { GateReason, Recommendation } from '@pintell/contracts';

import { decisionRadarEn } from './decision-radar.en.js';

/** What each recommendation asks of the firm, one line under its title. */
const adviceEn = {
  submit:
    'Every gate and minimum criterion we could read is met. Check the evidence of each before you submit.',
  complete_profile:
    'Some gates or minimum criteria are still open because your profile lacks the facts. Fill them in for a definite answer.',
  clarify:
    'What is still open depends on the tender’s wording, not on your profile. Send the client a clarification request before the deadline.',
  consider_jv:
    'You miss a minimum criterion on your own. A partner who covers it may qualify with you; check how the tender evaluates a joint venture.',
  do_not_submit:
    'A gate rules your firm out, or a minimum criterion is missed and the tender does not allow joint ventures.',
  closed: 'The submission deadline has passed; this tender can no longer be answered.',
} as const satisfies Readonly<Record<Recommendation, string>>;

/**
 * Why a gate came out as it did and what to do about it. `{detail}` is the
 * fact the gate rests on, already in words: a date, a country, a bank's
 * registration system, the submission languages or the JV evaluation rule.
 */
const gateReasonEn = {
  open: 'Open until {detail}.',
  closed: 'The deadline passed on {detail}.',
  no_deadline: 'The notice states no deadline; check the date in the tender text.',
  member_country: '{detail} is a member country of the bank, so your firm is eligible.',
  open_to_all:
    'The bank accepts firms from any country it does not bar, and {detail} is not barred.',
  country_not_listed:
    'We could not confirm that {detail} is eligible for this bank; check the eligibility clause of the notice.',
  country_missing: 'Your profile states no country of incorporation; add it.',
  country_unverified:
    '{detail} is eligible, but no registration certificate in your profile proves it yet.',
  bank_unknown:
    'We hold no eligibility rule for this bank; check the eligibility clause of the notice.',
  registered: '{detail}: your firm is registered.',
  registration_unverified:
    '{detail}: your account is marked active, but no registration ID or document backs it.',
  registration_stale:
    '{detail}: the registration was last checked over a month ago; confirm it is still active.',
  registration_lapsed: '{detail}: the registration has expired; renew it before the deadline.',
  not_registered:
    '{detail}: your profile shows no account; you can still register before the deadline.',
  language_held: 'Your firm works in a submission language ({detail}).',
  language_not_held:
    'The EOI must be written in one of these languages ({detail}), and none of them is among your working languages.',
  languages_missing:
    'The EOI must be written in one of these languages ({detail}); add your working languages to your profile.',
  declared_clear: 'You declared that no development bank has debarred your firm.',
  screened_clear:
    'You declared that your firm is not debarred, and the weekly sanctions screening found no close name.',
  possible_sanction_match:
    'A name on a debarment list is close to one of your firm’s names. It is only a possible match, not a finding: a person has to review it.',
  declared_debarred: 'You declared that your firm is debarred, which rules it out.',
  not_declared: 'You have not declared whether your firm is debarred; answer it in your profile.',
  jv_rule_clear: 'Joint ventures are allowed. Evaluation: {detail}.',
  jv_rule_unclear:
    'Joint ventures are allowed, but the tender does not say clearly how their experience is counted; ask the client.',
  jv_not_allowed: 'The tender does not allow joint ventures: your firm must qualify alone.',
  bidder_kind_matches: 'The selection is open to your kind of bidder.',
  individuals_only:
    'This is a selection of individual consultants: a firm cannot submit an EOI. An expert of your firm may apply in their own name.',
  firms_only:
    'This selection is for consulting firms: an individual consultant cannot bid alone, only as an expert in a firm’s team.',
} as const satisfies Readonly<Record<GateReason, string>>;

/**
 * The decision card (M3 §4): the advice, the gates, the coverage of each tier
 * of criteria, what to fix, prove or ask, and the tender's own rules. It shows
 * coverage, never a chance of winning, and says why.
 */
export const complianceDecisionEn = {
  decision: {
    title: 'Bid decision',
    recommendation: 'Recommendation',
    advice: adviceEn,
    minimumLine: 'Minimum criteria: {satisfied} of {total} met',
    gates: {
      title: 'Gates',
      none: 'No system gate applies to this tender.',
    },
    gateReason: gateReasonEn,
    coverage: {
      title: 'Coverage',
      tier: {
        gate: 'Gate criteria',
        minimum: 'Minimum criteria',
        graded: 'Graded criteria',
      },
      met: '{satisfied} of {total} met',
      breakdown: '{failed} not met · {unknown} open',
      none: 'none read',
    },
    lists: {
      gaps: 'Gaps',
      gapsLead: 'What keeps you out as things stand.',
      needsEvidence: 'Add evidence',
      needsEvidenceLead: 'Met on your word alone: a document would settle these.',
      needsClarification: 'Ask the client',
      needsClarificationLead:
        'The tender’s wording leaves these open: request a clarification before the deadline.',
      unlisted: 'Not shown on this page: {count}',
    },
    rules: {
      title: 'Tender rules',
      selectionMethod: 'Selection method',
      submissionLanguages: 'Submission languages',
      jvAllowed: 'Joint ventures allowed',
      jvEvaluation: 'How a joint venture is evaluated',
      subconsultantExperienceCounted: 'Subconsultants’ experience counted',
      oneEoiPerFirm: 'One EOI per firm',
      keyExpertsEvaluatedAtShortlist: 'Key experts evaluated at shortlisting',
      yes: 'Yes',
      no: 'No',
      ambiguity: 'Left open by the tender',
      showQuotes: 'Show the tender’s wording ({count})',
      hideQuotes: 'Hide the tender’s wording',
    },
    radar: decisionRadarEn,
    disclaimer:
      'Informational only: verify it against the REOI text. Your firm is responsible for its submission. No chance of winning is shown, because the shortlist compares firms whose profiles are not known here.',
  },
} as const;
