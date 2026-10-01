import { Injectable } from '@nestjs/common';
import {
  type CreateSavedSearchBody,
  ensureError,
  type JsonObject,
  jsonObjectSchema,
  MAX_SAVED_SEARCHES,
  type SavedSearch,
  type SavedSearchListResponse,
  type TenderFilters,
  tenderFiltersSchema,
  type UpdateSavedSearchBody,
} from '@pintell/contracts';
import { InjectPinoLogger } from 'nestjs-pino';

import type { Principal } from '../../common/auth/principal.js';
import { AppError, notFound } from '../../common/errors/app-error.js';
import type { LogSink } from '../../common/logging/log-sink.js';
import { isUuid } from '../member/active-organization.js';
import { type SavedSearchRow, SavedSearchesRepository } from './saved-searches.repository.js';

/** New matches are counted up to this; the badge shows "99+". */
export const NEW_MATCHES_CAP = 100;
/** How far back an unread count looks, whatever the last alert: bounded work per search. */
const NEW_MATCHES_WINDOW_MS = 30 * 86_400_000;
/** Count queries in flight per list request. */
const COUNT_CONCURRENCY = 4;

/** Filters as stored: the parsed contract value, as JSON. */
export function storedFilters(filters: TenderFilters): JsonObject {
  return jsonObjectSchema.parse(JSON.parse(JSON.stringify(filters)));
}

async function inBatches<Item, Result>(
  items: readonly Item[],
  size: number,
  work: (item: Item) => Promise<Result>,
): Promise<Result[]> {
  const results: Result[] = [];
  for (let at = 0; at < items.length; at += size) {
    results.push(...(await Promise.all(items.slice(at, at + size).map(work))));
  }
  return results;
}

/**
 * Saved searches (L-63): a user's tender filters with an alert cadence.
 * Filters are validated with the tender list's own schema and stored parsed,
 * so the digest job reads exactly what the list would apply.
 */
@Injectable()
export class SavedSearchesService {
  constructor(
    private readonly repository: SavedSearchesRepository,
    @InjectPinoLogger(SavedSearchesService.name) private readonly logger: LogSink,
  ) {}

  async list(principal: Principal, organizationId: string): Promise<SavedSearchListResponse> {
    const rows = await this.repository.list(principal.userId, organizationId, MAX_SAVED_SEARCHES);
    const now = new Date();
    const items = await inBatches(rows, COUNT_CONCURRENCY, (row) => this.toView(row, now));
    return { items: items.flatMap((item) => (item === null ? [] : [item])) };
  }

  async create(
    principal: Principal,
    organizationId: string,
    body: CreateSavedSearchBody,
  ): Promise<SavedSearch> {
    const created = await this.repository.create(
      principal.userId,
      organizationId,
      { name: body.name, filters: storedFilters(body.filters), frequency: body.frequency },
      MAX_SAVED_SEARCHES,
    );
    if (created === 'limit_reached') {
      throw new AppError(
        'conflict',
        409,
        `A user can keep at most ${MAX_SAVED_SEARCHES} saved searches.`,
      );
    }
    return this.required(created);
  }

  async update(
    principal: Principal,
    organizationId: string,
    id: string,
    body: UpdateSavedSearchBody,
  ): Promise<SavedSearch> {
    const row = isUuid(id)
      ? await this.repository.update(id, principal.userId, organizationId, {
          ...(body.name === undefined ? {} : { name: body.name }),
          ...(body.filters === undefined ? {} : { filters: storedFilters(body.filters) }),
          ...(body.frequency === undefined ? {} : { frequency: body.frequency }),
        })
      : null;
    if (row === null) {
      throw notFound();
    }
    return this.required(row);
  }

  async remove(principal: Principal, organizationId: string, id: string): Promise<void> {
    const removed = isUuid(id)
      ? await this.repository.remove(id, principal.userId, organizationId)
      : false;
    if (!removed) {
      throw notFound();
    }
  }

  private async required(row: SavedSearchRow): Promise<SavedSearch> {
    const view = await this.toView(row, new Date());
    if (view === null) {
      throw new Error('A saved search just written does not parse');
    }
    return view;
  }

  /**
   * A stored search whose filters no longer parse (written by an older
   * release) is left out and logged, not shown with filters it does not have.
   */
  private async toView(row: SavedSearchRow, now: Date): Promise<SavedSearch | null> {
    const filters = tenderFiltersSchema.safeParse(row.filters);
    if (!filters.success) {
      this.logger.warn({ savedSearchId: row.id }, 'saved search filters no longer parse');
      return null;
    }
    const since = new Date(
      Math.max(
        (row.lastNotifiedAt ?? row.createdAt).getTime(),
        now.getTime() - NEW_MATCHES_WINDOW_MS,
      ),
    );
    let newMatches = 0;
    try {
      newMatches = await this.repository.countNew(filters.data, since, now, NEW_MATCHES_CAP);
    } catch (error) {
      // The badge is advisory; the search itself is still listed.
      this.logger.warn(
        { err: ensureError(error), savedSearchId: row.id },
        'new matches not counted',
      );
    }
    return {
      id: row.id,
      name: row.name,
      filters: filters.data,
      frequency: row.frequency,
      newMatches,
      lastNotifiedAt: row.lastNotifiedAt?.toISOString() ?? null,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }
}
