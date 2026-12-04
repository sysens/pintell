import type { RadarFinding, RadarResult } from '@pintell/contracts';

import { awardUsd, distinctAwards, distinctBids, winners } from './award-link.js';
import { evidence } from './evidence.js';
import { looseFirmKey } from './firm-key.js';
import type { RadarAward, RadarInput } from './inputs.js';
import { isCompetitive, methodKind } from './methods.js';
import { REOI, submissionPeriod } from './notice-period.js';
import { clear, finding, notApplicable, notChecked, signal } from './types.js';

/** Below this many awards a share says more about chance than about the buyer. */
const MIN_AWARDS = 5;

const round = (value: number): number => Math.round(value * 100) / 100;

function list(
  awards: readonly RadarAward[],
  describe: (award: RadarAward) => string,
): ReturnType<typeof evidence> {
  return evidence('computed', awards.slice(0, 8).map(describe).join('\n'), {});
}

/**
 * Who wins at this buyer. Repeat winners are common (65–72% of the Bank's
 * contracts go to firms that won before), so a repeat win is context, not
 * risk; a firm holding two fifths of the buyer's awarded value across three
 * or more contracts is the concentration OCP's guide flags (R058, > 40%).
 */
export function supplierConcentration(input: RadarInput): RadarResult {
  const code = 'supplier_concentration';
  if (input.project === null) {
    return notApplicable(code, 'no_project');
  }
  const priced = distinctAwards(input.projectAwards).flatMap((award) => {
    const usd = awardUsd(award, input);
    return usd === null ? [] : [{ award, usd }];
  });
  if (priced.length < MIN_AWARDS) {
    return notChecked(code, 'too_few_awards', { awards: priced.length });
  }
  const total = priced.reduce((sum, item) => sum + item.usd, 0);
  const byFirm = new Map<string, { name: string; awards: RadarAward[]; usd: number }>();
  for (const { award, usd } of priced) {
    const firms = winners(award).flatMap((bidder) =>
      bidder.jvMembers.length > 0 ? bidder.jvMembers : [bidder.name],
    );
    for (const firm of new Set(firms)) {
      // One firm under its Turkish and English spellings ("Grup"/"Group", "A.Ş."), not two.
      const key = looseFirmKey(firm);
      if (key.length < 3) {
        continue;
      }
      const entry = byFirm.get(key) ?? { name: firm, awards: [], usd: 0 };
      entry.awards.push(award);
      entry.usd += usd / Math.max(1, firms.length);
      byFirm.set(key, entry);
    }
  }
  const repeat = [...byFirm.values()]
    .filter((firm) => firm.awards.length >= 2)
    .sort((a, b) => b.usd - a.usd);
  const checked = { awards: priced.length, firms: byFirm.size, totalUsd: Math.round(total) };
  const findings: RadarFinding[] = repeat.slice(0, 5).map((firm) => {
    const share = total > 0 ? firm.usd / total : 0;
    const concentrated = firm.awards.length >= 3 && share > 0.4;
    return finding(
      concentrated ? 'supplier_concentration' : 'incumbent',
      concentrated ? 'medium' : 'info',
      'verified',
      { firm: firm.name, wins: firm.awards.length, usd: Math.round(firm.usd), share: round(share) },
      [
        list(
          firm.awards,
          (award) =>
            `${award.notice.id} · ${award.notice.noticeDate ?? '—'} · ${award.notice.title ?? ''}`,
        ),
      ],
    );
  });
  return findings.length === 0 ? clear(code, checked) : signal(code, findings, checked);
}

/**
 * Share of the buyer's awards made without competition. OCP's guide flags a
 * buyer above 30% (R024-type); UN agencies selected directly are left out.
 */
export function directSelectionShare(input: RadarInput): RadarResult {
  const code = 'direct_selection_share';
  if (input.project === null) {
    return notApplicable(code, 'no_project');
  }
  const awards = distinctAwards(input.projectAwards).filter(
    (award) => methodKind(award.notice.methodCode) !== 'individual',
  );
  if (awards.length < MIN_AWARDS) {
    return notChecked(code, 'too_few_awards', { awards: awards.length });
  }
  const direct = awards.filter((award) => methodKind(award.notice.methodCode) === 'direct');
  const share = direct.length / awards.length;
  const checked = { awards: awards.length, direct: direct.length, share: round(share) };
  if (share <= 0.3) {
    return clear(code, checked);
  }
  return signal(
    code,
    [
      finding('direct_selection_share', share >= 0.5 ? 'high' : 'medium', 'verified', checked, [
        list(
          direct,
          (award) =>
            `${award.notice.id} · ${award.notice.methodCode ?? ''} · ${winners(award)[0]?.name ?? ''}`,
        ),
      ]),
    ],
    checked,
  );
}

/**
 * Share of the buyer's competitive awards that list a single bid, against the
 * share among the same country's World Bank awards (single bidding varies
 * by country with a standard deviation of 21 points, so the baseline is per
 * country, never global).
 */
export function singleBidShare(input: RadarInput): RadarResult {
  const code = 'single_bid_share';
  if (input.project === null) {
    return notApplicable(code, 'no_project');
  }
  const competitive = distinctAwards(input.projectAwards).filter(
    (award) =>
      isCompetitive(methodKind(award.notice.methodCode)) && distinctBids(award.bidders).length > 0,
  );
  if (competitive.length < 8) {
    return notChecked(code, 'too_few_awards', { awards: competitive.length });
  }
  const single = competitive.filter((award) => distinctBids(award.bidders).length === 1);
  const share = single.length / competitive.length;
  const peer = input.peers.singleBidShareByCountry.get(input.project.country ?? '') ?? null;
  const checked = {
    awards: competitive.length,
    single: single.length,
    share: round(share),
    peerShare: peer === null ? null : round(peer.share),
    peerSample: peer?.sample ?? null,
  };
  if (peer === null || peer.sample < 50) {
    return notChecked(code, 'too_few_awards', checked);
  }
  if (share < 0.4 || share < peer.share + 0.15 || share < peer.share * 1.5) {
    return clear(code, checked);
  }
  return signal(
    code,
    [
      finding('single_bid_share', 'medium', 'verified', checked, [
        list(
          single,
          (award) =>
            `${award.notice.id} · ${award.notice.methodCode ?? ''} · ${award.notice.title ?? ''}`,
        ),
      ]),
    ],
    checked,
  );
}

/** The buyer's habit of short expression-of-interest periods (Annex XII 7.1 e.). */
export function shortSubmissionShare(input: RadarInput): RadarResult {
  const code = 'short_submission_share';
  if (input.project === null) {
    return notApplicable(code, 'no_project');
  }
  const results = input.projectNotices
    .filter((notice) => notice.noticeType === REOI)
    .map((notice) => ({ notice, result: submissionPeriod(notice) }))
    .filter(({ result }) => result.outcome === 'signal' || result.outcome === 'clear');
  if (results.length < MIN_AWARDS) {
    return notChecked(code, 'too_few_notices', { checked: results.length });
  }
  const short = results.filter(({ result }) =>
    result.findings.some((item) => item.kind === 'submission_period_short'),
  );
  const share = short.length / results.length;
  const checked = { checked: results.length, short: short.length, share: round(share) };
  if (share < 0.3) {
    return clear(code, checked);
  }
  const lines = short
    .slice(0, 8)
    .map(
      ({ notice, result }) =>
        `${notice.id} · ${notice.noticeDate ?? '—'} → ${notice.deadlineDate ?? '—'} · ${String(result.findings[0]?.facts.businessDays ?? '?')} business days`,
    );
  return signal(
    code,
    [
      finding('short_submission_share', share >= 0.5 ? 'high' : 'medium', 'verified', checked, [
        evidence('computed', lines.join('\n')),
      ]),
    ],
    checked,
  );
}

/**
 * The buyer's habit of rejecting most bids (four or more bids, three in five
 * rejected), against the same country's share: rejections run at 22% of
 * Uzbekistan's price-based awards and 6% of Tajikistan's, so one threshold
 * for all would flag a normal Uzbek buyer. Without a country baseline only a
 * share of 30% or more counts, and as a low signal.
 */
export function massRejectionShare(input: RadarInput): RadarResult {
  const code = 'mass_rejection_share';
  if (input.project === null) {
    return notApplicable(code, 'no_project');
  }
  const priced = distinctAwards(input.projectAwards).filter(
    (award) => methodKind(award.notice.methodCode) === 'price_competition',
  );
  if (priced.length < MIN_AWARDS) {
    return notChecked(code, 'too_few_awards', { awards: priced.length });
  }
  const mass = priced.filter((award) => {
    const bids = distinctBids(award.bidders);
    return (
      bids.length >= 4 &&
      bids.filter((bidder) => bidder.role === 'rejected').length / bids.length >= 0.6
    );
  });
  const share = mass.length / priced.length;
  const peer = input.peers.massRejectionShareByCountry.get(input.project.country ?? '') ?? null;
  const baseline = peer !== null && peer.sample >= 50 ? peer.share : null;
  const checked = {
    awards: priced.length,
    mass: mass.length,
    share: round(share),
    peerShare: baseline === null ? null : round(baseline),
    peerSample: peer?.sample ?? null,
  };
  const unusual =
    baseline === null
      ? share >= 0.3
      : share >= 0.2 && share >= baseline + 0.15 && share >= baseline * 1.5;
  if (!unusual) {
    return clear(code, checked);
  }
  const describe = (award: RadarAward) =>
    `${award.notice.id} · ${String(distinctBids(award.bidders).filter((bidder) => bidder.role === 'rejected').length)}/${String(distinctBids(award.bidders).length)} rejected · ${award.notice.title ?? ''}`;
  return signal(
    code,
    [
      finding('mass_rejection_share', baseline === null ? 'low' : 'medium', 'inferred', checked, [
        list(mass, describe),
      ]),
    ],
    checked,
  );
}
