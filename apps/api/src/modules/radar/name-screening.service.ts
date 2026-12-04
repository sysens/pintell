import { Injectable } from '@nestjs/common';
import type { NameScreening } from '@pintell/contracts';
import {
  debarmentListUrl,
  listConfirmedAt,
  matchParticipant,
  newestPerListing,
  prepareRadarSanctions,
  sanctionsListState,
  screenable,
} from '@pintell/domain/radar';

import { toCompanySanction } from './company-radar.service.js';
import { CompanyRadarRepository } from './company-radar.repository.js';

/** Listings shown per name, the closest first. */
const MATCHES_SHOWN = 10;

/** A name to screen; the country, when known, tells a namesake abroad from the listed firm. */
export interface NameToScreen {
  readonly name: string;
  readonly country: string | null;
}

/**
 * Free names (a JV partner, a subcontractor, a rival) against both debarment
 * lists, exactly as the radar screens a tender's bidders (docs/RADAR.md): one
 * row per listing, the same matching (`looseFirmKey` included) and the same
 * freshness rule, so a stale list screens nobody rather than clearing them.
 * A similar name is for a person to check, never a debarment by itself.
 */
@Injectable()
export class NameScreeningService {
  constructor(private readonly radar: CompanyRadarRepository) {}

  async screen(names: readonly NameToScreen[], now: Date = new Date()): Promise<NameScreening> {
    const list = await this.radar.sanctionList();
    const listings = newestPerListing(list.rows);
    const today = now.toISOString().slice(0, 10);
    const checkedAt = listConfirmedAt(listings, list.mirror)?.toISOString() ?? null;
    const reason = sanctionsListState(checkedAt, listings.length, today);
    if (reason !== null || checkedAt === null) {
      return { state: 'not_checked', reason: reason ?? 'no_sanctions_list', checkedAt };
    }
    const prepared = prepareRadarSanctions(listings);
    return {
      state: 'ready',
      checkedAt,
      names: names.map((named) => ({
        name: named.name,
        screened: screenable(named.name),
        matches: matchParticipant(named, prepared, { on: null, today })
          .slice(0, MATCHES_SHOWN)
          .map((match) => ({
            ...toCompanySanction(match),
            source: match.entry.source,
            url: debarmentListUrl(match.entry.source),
          })),
      })),
    };
  }
}
