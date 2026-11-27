import { Injectable } from '@nestjs/common';
import type { Locale } from '@pintell/contracts';
import { rolesForSeat, seatsFilling } from '@pintell/domain/matching';

import { DirectoryRepository } from '../directory.repository.js';
import { localized } from '../expert-view.js';
import { ExpertsService } from '../experts.service.js';
import { historiesOf, type SeatPool } from './expert-search-view.js';
import { ExpertSearchesRepository, seatCandidates } from './expert-searches.repository.js';

/**
 * The candidates of one seat that are scored, most recently updated first.
 * The largest seat (team leaders and project managers, with the experts of
 * its roles) holds about 3,800 experts after the second bulk import, and a
 * position must be held against all of them: past the ceiling the newest
 * profiles shut the rest out of every search, whatever they fit (at 2,000
 * that seat lost 1,800 experts unread). A seat that reaches the ceiling needs
 * the ranking moved into the query, not a higher number.
 */
export const CANDIDATE_POOL = 5000;

/** The experts a position's seat is filled from, as the match reads them. */
@Injectable()
export class SeatPools {
  constructor(
    private readonly searches: ExpertSearchesRepository,
    private readonly directory: DirectoryRepository,
    private readonly experts: ExpertsService,
  ) {}

  /** The candidates of each seat, read once however many positions share it. */
  async load(slugs: readonly string[], locale: Locale): Promise<Map<string, SeatPool>> {
    const wanted = [...new Set(slugs)];
    const known = new Map(
      (await this.searches.seats([...new Set(wanted.flatMap(seatsFilling))])).map((seat) => [
        seat.slug,
        seat,
      ]),
    );
    const loaded = await Promise.all(
      wanted
        .flatMap((slug) => {
          const seat = known.get(slug);
          return seat === undefined ? [] : [seat];
        })
        .map(async (seat) => {
          const filling = seatsFilling(seat.slug);
          const candidates = [
            seatCandidates(
              filling.flatMap((slug) => known.get(slug)?.id ?? []),
              filling.flatMap(rolesForSeat),
            ),
          ];
          const [bases, total] = await Promise.all([
            this.directory.page(candidates, {
              sort: 'updated',
              limit: CANDIDATE_POOL,
              offset: 0,
              locale,
            }),
            this.directory.count(candidates),
          ]);
          return { seat, bases, total };
        }),
    );
    // An expert may sit in one seat and be found for another by a role: one card each.
    const bases = new Map(loaded.flatMap((entry) => entry.bases).map((base) => [base.id, base]));
    const built = await this.experts.cardsWithParts([...bases.values()]);
    const cards = new Map(built.cards.map((card) => [card.id, card]));
    const histories = historiesOf(built.parts);
    return new Map(
      loaded.map(({ seat, bases: seatBases, total }) => [
        seat.slug,
        {
          seat: { id: seat.id, slug: seat.slug, name: localized(seat) },
          total,
          cards: seatBases.flatMap((base) => {
            const card = cards.get(base.id);
            return card === undefined ? [] : [card];
          }),
          histories,
        },
      ]),
    );
  }
}
