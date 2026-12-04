import type { RadarCode, RadarResult } from '@pintell/contracts';

import { awardAnomalies } from './award-history.js';
import { linkedAwards } from './award-link.js';
import { priceAboveEstimate, priceAboveEvaluated } from './award-prices.js';
import { directSelection, lowestBidNotAwarded, massRejection, singleBid } from './award-radars.js';
import {
  directSelectionShare,
  massRejectionShare,
  shortSubmissionShare,
  singleBidShare,
  supplierConcentration,
} from './buyer-radars.js';
import { restrictiveCriteria } from './criteria.js';
import { citedEdition, CURRENT_EDITION, regulationsEdition } from './editions.js';
import type { RadarAward, RadarInput, RadarNotice } from './inputs.js';
import {
  amendment,
  contactEmailText,
  deadlineText,
  referenceText,
  webmailContact,
} from './notice-facts.js';
import { submissionPeriod } from './notice-period.js';
import { inspectionPanel, teamLeadChange } from './project-context.js';
import {
  cancellation,
  closingExtension,
  disbursementLag,
  idleFinancing,
  isrRating,
} from './project-radars.js';
import { noticeFamilies, retender, retenderFrequency, type NoticeFamily } from './retender.js';
import { sanctionedParticipant, sanctionedParticipants } from './sanction-radars.js';
import { notApplicable, signal, worse } from './types.js';

/**
 * Runs an award radar over every award of the notice (a tender split into
 * lots has one award notice per lot) and keeps them as one result: the
 * findings of all, or the first award's outcome when none found anything.
 */
function overAwards(
  code: RadarCode,
  awards: readonly RadarAward[],
  run: (award: RadarAward) => RadarResult,
): RadarResult {
  if (awards.length === 0) {
    return notApplicable(code, 'no_award');
  }
  const results = awards.map(run);
  const findings = results.flatMap((result) => result.findings);
  const first = results[0];
  if (findings.length === 0 || first === undefined) {
    return first ?? notApplicable(code, 'no_award');
  }
  return signal(code, findings.slice(0, 20), { awards: awards.length });
}

/**
 * A project's re-tender families, worked out once per notice list: every
 * notice of the project is run against the same list, and pairing its
 * hundreds of notices again for each one stalled a 584-notice project.
 */
const familyCache = new WeakMap<readonly RadarNotice[], NoticeFamily[]>();

function familiesOf(notices: readonly RadarNotice[]): NoticeFamily[] {
  const known = familyCache.get(notices);
  if (known !== undefined) {
    return known;
  }
  const families = noticeFamilies(notices);
  familyCache.set(notices, families);
  return families;
}

/** The notice's own radars and its award's. */
export function runNoticeRadars(input: RadarInput): RadarResult[] {
  const { notice } = input;
  const families =
    input.projectNotices.length > 0 ? familiesOf(input.projectNotices) : noticeFamilies([notice]);
  const awards = linkedAwards(input);
  const results = [
    submissionPeriod(notice),
    deadlineText(notice),
    referenceText(notice),
    contactEmailText(notice),
    webmailContact(notice, input.projectNotices),
    amendment(notice),
    retender(notice, families),
    restrictiveCriteria(notice, input.projectNotices),
    regulationsEdition(input),
    overAwards('single_bid', awards, (award) => singleBid(award, input)),
    overAwards('lowest_bid_not_awarded', awards, lowestBidNotAwarded),
    overAwards('price_above_evaluated', awards, (award) => priceAboveEvaluated(award, input)),
    overAwards('price_above_estimate', awards, (award) => priceAboveEstimate(award, input)),
    overAwards('mass_rejection', awards, massRejection),
    sanctionedParticipant(awards, input),
    overAwards('direct_selection', awards, (award) => directSelection(award, input)),
  ];
  // Rule paragraphs are the 7th edition's; a notice under an older one may number them differently.
  const cited = citedEdition(notice);
  return cited === null || cited >= CURRENT_EDITION
    ? results
    : results.map((result) =>
        result.basis === 'rule'
          ? { ...result, checked: { ...result.checked, citedEdition: cited } }
          : result,
      );
}

/** The buyer's history and the project's health: the same for every notice of the project. */
export function runProjectRadars(input: RadarInput): RadarResult[] {
  const families = familiesOf(input.projectNotices);
  return [
    supplierConcentration(input),
    directSelectionShare(input),
    singleBidShare(input),
    shortSubmissionShare(input),
    massRejectionShare(input),
    retenderFrequency(input.projectNotices, families, input.today),
    sanctionedParticipants(input),
    awardAnomalies(input),
    isrRating(input),
    disbursementLag(input),
    closingExtension(input),
    cancellation(input),
    idleFinancing(input),
    teamLeadChange(input),
    inspectionPanel(input),
  ];
}

/** The most serious severity among signals, for a list badge; null when nothing fired. */
export function topSeverity(results: readonly RadarResult[]): RadarResult['severity'] {
  return results.reduce<RadarResult['severity']>(
    (top, result) =>
      result.severity === null ? top : top === null ? result.severity : worse(top, result.severity),
    null,
  );
}
