import type { RadarFinding, RadarResult, RadarSeverity } from '@pintell/contracts';

import { distinctAwards, textRole } from './award-link.js';
import { awardQuote } from './award-radars.js';
import { evidence } from './evidence.js';
import type { BidderRole, RadarAward, RadarInput } from './inputs.js';
import {
  listedFrom,
  matchParticipant,
  type ParticipantMatch,
  WORLD_BANK_SANCTIONS,
} from './sanctions.js';
import { listFreshness } from './sanctions-list.js';
import { clear, finding, notApplicable, notChecked, signal } from './types.js';

/**
 * Why the lists screen nobody on `today`, or null when they can: none held,
 * or last confirmed longer ago than the radar allows. Partner screening
 * applies the same rule.
 */
export function sanctionsListState(
  fetchedAt: string | null,
  entries: number,
  today: string,
): 'no_sanctions_list' | 'stale_sanctions_list' | null {
  if (fetchedAt === null || entries === 0) {
    return 'no_sanctions_list';
  }
  return listFreshness(fetchedAt, today)?.stale === true ? 'stale_sanctions_list' : null;
}

function listState(input: RadarInput): 'no_sanctions_list' | 'stale_sanctions_list' | null {
  return sanctionsListState(input.sanctions.fetchedAt, input.sanctions.entries.length, input.today);
}

/**
 * Whether the listing bars a firm from Bank-financed tenders. Every row of the
 * Bank's own list does ("World Bank", "ADB cross debarment"). On the IDB's
 * list, its "WBG cross debarment" rows are the Bank's own debarments and its
 * "ADB / AfDB / EBRD cross debarment" rows are enforced by every bank under
 * the 2010 mutual enforcement agreement. A row marked only "IDB" is the IDB's
 * own sanction, which the Bank enforces only when it qualifies for cross
 * debarment; the list does not say whether it did (Tractebel, 2021–2025).
 */
export function barsBankTenders(sanctionedBy: string | null): boolean | null {
  return /cross[-\s]?debarment|\bWBG\b|World Bank/iu.test(sanctionedBy ?? '') ? true : null;
}

const WORLD_BANK_LIST =
  'https://www.worldbank.org/en/projects-operations/procurement/debarred-firms';
const IDB_LIST =
  'https://www.iadb.org/en/who-we-are/transparency/sanctions-system/sanctioned-firms-and-individuals';

/** The published list a listing came from (`source`), where a reader can confirm it. */
export function debarmentListUrl(source: string): string {
  return source === WORLD_BANK_SANCTIONS ? WORLD_BANK_LIST : IDB_LIST;
}

/**
 * How serious a listed name is, by what the firm did in the tender. A firm
 * the buyer rejected was kept out (the debarment may be why); one that won
 * while debarred is the case the Regulations' due diligence (Annex II 11.1)
 * exists to stop. A sanction not established to bind Bank tenders is context.
 */
function severityOf(role: BidderRole, match: ParticipantMatch): RadarSeverity {
  if (match.debarredOnDate !== true || barsBankTenders(match.entry.sanctionedBy) !== true) {
    return 'low';
  }
  const byRole: Record<BidderRole, RadarSeverity> = {
    awarded: 'high',
    evaluated: 'medium',
    rejected: 'low',
  };
  const severity = byRole[role];
  // A namesake from another country is not the listed firm until a person checks.
  return match.sameCountry === false && severity !== 'low'
    ? severity === 'high'
      ? 'medium'
      : 'low'
    : severity;
}

interface Participant {
  readonly name: string;
  readonly country: string | null;
  readonly role: BidderRole;
  readonly award: RadarAward;
}

/**
 * Every firm that bid, joint-venture members included. A member's country is
 * not its lead's, and its list is read from the notice text where the text
 * names it (see `textRole`).
 */
function participants(awards: readonly RadarAward[]): Participant[] {
  return awards.flatMap((award) =>
    award.bidders.flatMap((bidder) => [
      {
        name: bidder.name,
        country: bidder.country,
        role: textRole(award, bidder.name) ?? bidder.role,
        award,
      },
      ...bidder.jvMembers
        .filter((member) => member.trim() !== '' && member !== bidder.name)
        .map((member) => ({
          name: member,
          country: null,
          role: textRole(award, member) ?? bidder.role,
          award,
        })),
    ]),
  );
}

function screen(awards: readonly RadarAward[], input: RadarInput): RadarFinding[] {
  const findings: RadarFinding[] = [];
  const seen = new Set<string>();
  for (const participant of participants(awards)) {
    const on = participant.award.awardDate ?? participant.award.notice.noticeDate;
    const [match] = matchParticipant(participant, input.sanctions.entries, {
      on,
      today: input.today,
    });
    const key = `${participant.award.notice.id}:${match?.entry.id ?? ''}`;
    if (match === undefined || seen.has(key)) {
      continue;
    }
    seen.add(key);
    const { entry } = match;
    const exact = match.score === 1;
    const facts = {
      participant: participant.name,
      role: participant.role,
      notice: participant.award.notice.id,
      noticeDate: on,
      listed: entry.name,
      listedCountry: entry.country ?? entry.nationality,
      sanctionedBy: entry.sanctionedBy,
      barsBankTenders: barsBankTenders(entry.sanctionedBy),
      from: entry.from,
      until: entry.until,
      score: match.score,
      debarredOnDate: match.debarredOnDate,
      debarredToday: match.debarredToday,
      sameCountry: match.sameCountry,
    };
    const listQuote = [
      entry.name,
      entry.country ?? entry.nationality,
      entry.sanctionedBy,
      entry.practice,
      `${entry.from ?? '?'} – ${entry.until ?? 'ongoing'}`,
    ]
      .filter((part): part is string => part !== null && part !== '')
      .join(' · ');
    const proof = [
      evidence('sanctions_list', listQuote, {
        highlights: [entry.name],
        url: debarmentListUrl(entry.source),
        locator: entry.source,
      }),
      awardQuote(participant.award, [participant.name]),
    ];
    findings.push(
      exact
        ? finding(
            'sanctioned_name_match',
            severityOf(participant.role, match),
            match.sameCountry === false ? 'human_check' : 'verified',
            facts,
            proof,
          )
        : finding('sanctioned_name_similar', 'low', 'human_check', facts, proof),
    );
  }
  return findings;
}

/** A bidder or joint-venture member of this tender's award on a debarment list. */
export function sanctionedParticipant(
  awards: readonly RadarAward[],
  input: RadarInput,
): RadarResult {
  const code = 'sanctioned_participant';
  if (awards.length === 0) {
    return notApplicable(code, 'no_award');
  }
  const state = listState(input);
  if (state !== null) {
    return notChecked(code, state);
  }
  const findings = screen(awards, input);
  const checked = {
    participants: participants(awards).length,
    listEntries: input.sanctions.entries.length,
    listedFromCountry: listedFrom(input.sanctions.entries, input.notice.country),
  };
  return findings.length === 0
    ? clear(code, checked)
    : signal(code, findings.slice(0, 20), checked);
}

/** Listed firms that took part in any of the project's tenders. */
export function sanctionedParticipants(input: RadarInput): RadarResult {
  const code = 'sanctioned_participants';
  if (input.project === null) {
    return notApplicable(code, 'no_project');
  }
  const awards = distinctAwards(input.projectAwards);
  if (awards.length === 0) {
    return notChecked(code, 'too_few_awards', { awards: 0 });
  }
  const state = listState(input);
  if (state !== null) {
    return notChecked(code, state);
  }
  const findings = screen(awards, input);
  const checked = {
    awards: awards.length,
    participants: participants(awards).length,
    listedFromCountry: listedFrom(input.sanctions.entries, input.project.country),
  };
  return findings.length === 0
    ? clear(code, checked)
    : signal(code, findings.slice(0, 20), checked);
}
