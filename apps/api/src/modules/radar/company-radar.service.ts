import { Injectable, NotFoundException } from '@nestjs/common';
import type {
  CompanyRadar,
  CompanyRadarAward,
  CompanySanction,
  RadarCode,
  RadarSeverity,
} from '@pintell/contracts';
import {
  barsBankTenders,
  listConfirmedAt,
  matchParticipant,
  newestPerListing,
  type ParticipantMatch,
  prepareRadarSanctions,
} from '@pintell/domain/radar';

import { nameKeyFromSlug } from '../companies/company.mapper.js';
import {
  type AwardSignals,
  type CompanySpelling,
  CompanyRadarRepository,
} from './company-radar.repository.js';

const RANK: Readonly<Record<RadarSeverity, number>> = { high: 0, medium: 1, low: 2, info: 3 };
/** Listings and awards shown at most, the most serious first. */
const SANCTIONS_SHOWN = 20;
const AWARDS_SHOWN = 50;

/** The worst level and the codes that raised it; null when the award checks raised nothing. */
function flagged(signals: AwardSignals): { severity: RadarSeverity; codes: RadarCode[] } | null {
  if (signals.length === 0) {
    return null;
  }
  const sorted = [...signals].sort((left, right) => RANK[left.severity] - RANK[right.severity]);
  const worst = sorted[0];
  return worst === undefined
    ? null
    : { severity: worst.severity, codes: sorted.map((signal) => signal.code) };
}

/** A listing a name matched, as the company page and the partner screening show it. */
export function toCompanySanction(match: ParticipantMatch): CompanySanction {
  return {
    listed: match.entry.name,
    sanctionedBy: match.entry.sanctionedBy,
    country: match.entry.country ?? match.entry.nationality,
    practice: match.entry.practice,
    from: match.entry.from,
    until: match.entry.until,
    activeToday: match.debarredToday,
    barsBankTenders: barsBankTenders(match.entry.sanctionedBy),
    match: match.score === 1 ? 'exact' : 'similar',
    sameCountry: match.sameCountry,
  };
}

/**
 * Each listing once, as the closest of the company's spellings matched it
 * (an exact name over a similar one, then a match in the listing's country).
 */
function bestPerListing(
  spellings: readonly CompanySpelling[],
  match: (spelling: CompanySpelling) => ParticipantMatch[],
): ParticipantMatch[] {
  const best = new Map<ParticipantMatch['entry'], ParticipantMatch>();
  for (const found of spellings.flatMap(match)) {
    const held = best.get(found.entry);
    const closer =
      held === undefined ||
      found.score > held.score ||
      (found.score === held.score && found.sameCountry === true && held.sameCountry !== true);
    if (closer) {
      best.set(found.entry, found);
    }
  }
  return [...best.values()].sort((left, right) => right.score - left.score);
}

/**
 * A company against the debarment list, and the awards it took part in that
 * the radar's award checks flagged (docs/RADAR.md). Every spelling of the
 * firm counts (docs/ARCHITECTURE.md, "One firm, many spellings"): its awards
 * under each, and each against the list. The listing that names it says what
 * kind of match it is; a similar name is for a person to check.
 */
@Injectable()
export class CompanyRadarService {
  constructor(private readonly radar: CompanyRadarRepository) {}

  async forCompany(slug: string, now: Date = new Date()): Promise<CompanyRadar> {
    const { keys } = await this.radar.firm(nameKeyFromSlug(slug));
    const [spellings, list, awards] = await Promise.all([
      this.radar.spellings(keys),
      this.radar.sanctionList(),
      this.radar.awardFlags(keys),
    ]);
    if (spellings.length === 0) {
      throw new NotFoundException();
    }
    const listings = newestPerListing(list.rows);
    const today = now.toISOString().slice(0, 10);
    const prepared = prepareRadarSanctions(listings);
    const sanctions = bestPerListing(spellings, (spelling) =>
      matchParticipant(spelling, prepared, { on: null, today }),
    )
      .slice(0, SANCTIONS_SHOWN)
      .map(toCompanySanction);
    const flags = awards
      .flatMap((award): CompanyRadarAward[] => {
        const flag = flagged(award.signals);
        return flag === null
          ? []
          : [
              {
                noticeId: award.noticeId,
                title: award.title ?? award.noticeId,
                role: award.role,
                awardDate: award.awardDate,
                severity: flag.severity,
                codes: flag.codes.slice(0, 10),
              },
            ];
      })
      .sort((left, right) => RANK[left.severity] - RANK[right.severity])
      .slice(0, AWARDS_SHOWN);
    return {
      sanctions,
      sanctionsCheckedAt: listConfirmedAt(listings, list.mirror)?.toISOString() ?? null,
      awards: flags,
      awardsChecked: new Set(awards.map((award) => award.noticeId)).size,
    };
  }
}
