import { isTransientFailure } from '@pintell/ai';
import type { TeamLeadLookup } from '@pintell/ai/enrichment';
import type { EmailSource } from '@pintell/contracts';
import type { TeamLeadLink } from '@pintell/db/schema';
import { isStaffEmail } from '@pintell/domain/tenders';

/** What the enrichment reads of a stored team lead. */
export interface StoredTeamLead {
  readonly key: string;
  readonly name: string;
  /** Set from the Bank's own staff page (first-party); a search never overwrites it. */
  readonly title: string | null;
  readonly unit: string | null;
  readonly dutyStation: string | null;
  readonly email: string | null;
  readonly emailSource: EmailSource | null;
}

export interface EmailChange {
  readonly address: string;
  readonly source: EmailSource;
  readonly confidence: number | null;
}

export interface TeamLeadUpdate {
  readonly title: string | null;
  readonly unit: string | null;
  readonly dutyStation: string | null;
  /** Absent: the stored address stands. */
  readonly email?: EmailChange;
  readonly summary?: string | null;
  readonly links?: TeamLeadLink[];
  /** Null leaves the person due for another lookup (the search could not run this time). */
  readonly enrichedAt: Date | null;
}

/**
 * The address to store, if it changes. An address printed on a Bank page
 * (`verified`, on the staff domain) replaces a pattern one and nothing
 * replaces a verified one; the pattern (first initial + surname at the staff
 * domain) only ever fills an empty address, labelled so it is never presented
 * as confirmed.
 */
export function emailChange(stored: StoredTeamLead, lookup: TeamLeadLookup): EmailChange | null {
  const { email, emailSource, emailConfidence } = lookup.profile;
  if (email === null || emailSource === null || stored.emailSource === 'verified') {
    return null;
  }
  if (emailSource === 'verified' && isStaffEmail(email) && email !== stored.email) {
    return { address: email, source: 'verified', confidence: emailConfidence };
  }
  if (emailSource === 'pattern' && stored.email === null) {
    return { address: email, source: 'pattern', confidence: emailConfidence };
  }
  return null;
}

/**
 * Pure: a lookup applied to a stored person (L-15). The pattern address is
 * always offered by the lookup, even when the search did not run, so a person
 * with no address gets the candidate either way. Title, unit and duty station
 * from the Bank's own page outrank a search. A transient failure (rate limit,
 * outage) leaves the person due; any other outcome marks them enriched.
 */
export function teamLeadUpdate(
  stored: StoredTeamLead,
  lookup: TeamLeadLookup,
  liveLinks: readonly TeamLeadLink[],
  now: Date,
): TeamLeadUpdate {
  const change = emailChange(stored, lookup);
  const identity = {
    title: stored.title,
    unit: stored.unit,
    dutyStation: stored.dutyStation,
    ...(change === null ? {} : { email: change }),
  };
  if (lookup.status === 'skipped') {
    const transient =
      lookup.reason !== 'invalid_name' &&
      lookup.reason !== 'no_provider' &&
      isTransientFailure(lookup.reason);
    return { ...identity, enrichedAt: transient ? null : now };
  }
  const { profile } = lookup;
  return {
    ...identity,
    title: stored.title ?? profile.title,
    unit: stored.unit ?? profile.unit,
    dutyStation: stored.dutyStation ?? profile.location,
    summary: profile.summary,
    links: [...liveLinks],
    enrichedAt: now,
  };
}
