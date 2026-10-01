import { type JsonObject, tenderFiltersSchema } from '@pintell/contracts';
import type { JobPayload } from '@pintell/jobs';
import { Injectable } from '@nestjs/common';

import { Clock } from '../../infra/clock.js';
import type { JobContext, JobResult } from '../../runtime/handler.js';
import { notificationRow } from '../shared/notifications.js';
import { type DueSearch, type Matches, SavedSearchStore } from './saved-search-store.js';

/** Notice ids a digest names; the contract caps the list at ten. */
export const DIGEST_TOP_NOTICES = 10;
const PAGE = 200;

/**
 * The window a digest covers: notices first mirrored after the last digest,
 * up to this run's start. A search never announced starts at its own
 * creation, so a new alert reports what is new, not the archive it matches.
 */
export function digestWindow(
  search: DueSearch,
  now: Date,
): { readonly since: Date; readonly until: Date } {
  return { since: search.lastNotifiedAt ?? search.createdAt, until: now };
}

/** Pure: the notification for a window's matches; none when nothing matched. */
export function digestNotification(
  search: DueSearch,
  matches: Matches,
  now: Date,
): { readonly type: string; readonly payload: JsonObject } | null {
  if (matches.count === 0) {
    return null;
  }
  return notificationRow(
    'saved_search_match',
    {
      savedSearchId: search.id,
      savedSearchName: search.name,
      matches: matches.count,
      noticeIds: matches.noticeIds.slice(0, DIGEST_TOP_NOTICES),
    },
    now,
  );
}

/**
 * Saved-search alerts of one cadence (L-63): for every saved search, the
 * tenders first mirrored since its last digest that match its filters — the
 * same filter builder the tender list uses — become one in-app notification,
 * and the high-water mark advances whether or not anything matched.
 */
@Injectable()
export class SavedSearchDigestHandler {
  constructor(
    private readonly store: SavedSearchStore,
    private readonly clock: Clock,
  ) {}

  async handle(
    payload: JobPayload<'saved-search-digest'>,
    context: JobContext,
  ): Promise<JobResult> {
    const now = this.clock.now();
    let searches = 0;
    let notified = 0;
    let invalid = 0;
    let raced = 0;
    let afterId: string | null = null;
    for (;;) {
      const page = await this.store.due(payload.frequency, afterId, PAGE);
      for (const search of page) {
        searches += 1;
        const filters = tenderFiltersSchema.safeParse(search.filters);
        if (!filters.success) {
          // The API validates on write; a row that no longer parses (the schema
          // moved on) is reported, not guessed at, and keeps its mark.
          invalid += 1;
          context.log.warn(
            { savedSearchId: search.id },
            'saved search filters no longer valid; skipped',
          );
          continue;
        }
        const window = digestWindow(search, now);
        const matches = await this.store.matches(
          filters.data,
          window.since,
          window.until,
          DIGEST_TOP_NOTICES,
        );
        const notification = digestNotification(search, matches, now);
        if (!(await this.store.deliver(search, window.until, notification))) {
          raced += 1;
        } else if (notification !== null) {
          notified += 1;
        }
      }
      if (page.length < PAGE) {
        break;
      }
      afterId = page.at(-1)?.id ?? null;
    }
    return { frequency: payload.frequency, searches, notified, invalid, raced };
  }
}
