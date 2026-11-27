import type {
  ExpertLookupEmail,
  ExpertLookupPosition,
  JsonObject,
  JsonValue,
  LookupEmailStatus,
} from '@pintell/contracts';
import { z } from 'zod';

import type { PeopleDataResult } from './people-data.js';

/**
 * What a lookup reads out of the gateway's answers. A profile comes back in
 * the shape of whichever provider served it, so the positions are read by the
 * names providers commonly use, not by one provider's schema; an answer that
 * uses none of them yields no position rather than a wrong one.
 */

const MAX_POSITIONS = 3;
const LINE_LENGTH = 200;
const DESCRIPTION_LENGTH = 2000;

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

export function isRecord(value: JsonValue | undefined): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function first(record: JsonObject, keys: readonly string[]): JsonValue {
  for (const key of keys) {
    if (record[key] !== undefined && record[key] !== null) {
      return record[key];
    }
  }
  return null;
}

export function line(value: JsonValue | undefined, limit = LINE_LENGTH): string | null {
  if (typeof value !== 'string') {
    return null;
  }
  const cleaned = value.replace(/\s+/gu, ' ').trim().slice(0, limit);
  return cleaned === '' ? null : cleaned;
}

function paragraph(value: JsonValue | undefined): string | null {
  if (typeof value !== 'string') {
    return null;
  }
  const cleaned = value
    .split('\n')
    .map((row) => row.replace(/[ \t]+/gu, ' ').trim())
    .join('\n')
    .replace(/\n{3,}/gu, '\n\n')
    .trim()
    .slice(0, DESCRIPTION_LENGTH);
  return cleaned === '' ? null : cleaned;
}

/** A company as a name, or as an object that carries one. */
function named(value: JsonValue | undefined): string | null {
  return isRecord(value) ? line(first(value, ['name', 'companyName', 'title'])) : line(value);
}

function padded(month: number): string {
  return String(month).padStart(2, '0');
}

/** `YYYY-MM` or `YYYY` out of `{year, month}`, `2025-09-01`, `Sep 2025` or `2025`. */
export function partialMonth(value: JsonValue | undefined): string | null {
  if (isRecord(value)) {
    const year = Number(value.year);
    const month = Number(value.month);
    if (!Number.isInteger(year) || year < 1900 || year > 2100) {
      return null;
    }
    return Number.isInteger(month) && month >= 1 && month <= 12
      ? `${year}-${padded(month)}`
      : String(year);
  }
  if (typeof value === 'number' && Number.isInteger(value) && value >= 1900 && value <= 2100) {
    return String(value);
  }
  if (typeof value !== 'string') {
    return null;
  }
  const iso = /^(\d{4})(?:-(\d{2}))?/u.exec(value.trim());
  if (iso !== null) {
    const month = Number(iso[2]);
    return iso[2] !== undefined && month >= 1 && month <= 12
      ? `${iso[1]}-${iso[2]}`
      : (iso[1] ?? null);
  }
  const worded = /^([A-Za-z]{3})[a-z]*\.?\s+(\d{4})/u.exec(value.trim());
  if (worded !== null) {
    const month = MONTHS.indexOf((worded[1] ?? '').toLowerCase());
    return month === -1 ? (worded[2] ?? null) : `${worded[2]}-${padded(month + 1)}`;
  }
  return null;
}

function period(entry: JsonObject): JsonObject {
  const nested = first(entry, ['timePeriod', 'dateRange', 'dates', 'date']);
  return isRecord(nested) ? nested : {};
}

/** Whether the profile says the position is held now. */
function isCurrent(entry: JsonObject): boolean {
  const flag = first(entry, ['current', 'ongoing', 'isCurrent', 'is_current']);
  if (typeof flag === 'boolean') {
    return flag;
  }
  const range = first(entry, ['dateRange', 'duration', 'date_range']);
  if (typeof range === 'string' && /present|current|hozir|настоящ/iu.test(range)) {
    return true;
  }
  const dated = { ...entry, ...period(entry) };
  const hasStart =
    first(dated, ['startDate', 'start_date', 'starts_at', 'start', 'startedOn']) !== null;
  const end = first(dated, ['endDate', 'end_date', 'ends_at', 'end', 'endedOn']);
  // A dated position with no end is held now; one with no dates at all says nothing.
  return hasStart && (end === null || (typeof end === 'string' && /present|current/iu.test(end)));
}

function position(entry: JsonObject): ExpertLookupPosition {
  const dated = { ...entry, ...period(entry) };
  // A list of positions names the employer `name` where it names the role `jobTitle`.
  const title = line(first(entry, ['jobTitle', 'job_title', 'title', 'position', 'role']));
  return {
    title,
    employer:
      named(first(entry, ['companyName', 'company_name', 'company', 'organization', 'employer'])) ??
      (first(entry, ['jobTitle', 'job_title']) === null ? null : line(entry.name)),
    location: line(first(entry, ['locationName', 'location', 'geoLocationName', 'location_name'])),
    startDate: partialMonth(
      first(dated, ['startDate', 'start_date', 'starts_at', 'start', 'startedOn']),
    ),
    description: paragraph(first(entry, ['description', 'summary'])),
  };
}

/** The positions a profile answer says are held now, the first ones it lists. */
export function currentPositions(raw: JsonValue): ExpertLookupPosition[] {
  if (!isRecord(raw)) {
    return [];
  }
  const listed = first(raw, [
    'experiences',
    'experience',
    'positions',
    'position',
    'work_experience',
  ]);
  const entries = Array.isArray(listed) ? listed.filter(isRecord) : [];
  const held = entries
    .filter(isCurrent)
    .map(position)
    .filter((entry) => entry.title !== null || entry.employer !== null)
    .slice(0, MAX_POSITIONS);
  if (held.length > 0) {
    return held;
  }
  // No dated list: what the profile's own head says of the present job.
  const current = isRecord(raw.currentPosition) ? raw.currentPosition : {};
  const title = line(first({ ...raw, ...current }, ['jobTitle', 'job_title', 'title']));
  const employer =
    named(first(raw, ['companyName', 'company_name', 'company'])) ?? line(current.name);
  return employer === null
    ? []
    : [{ title, employer, location: null, startDate: null, description: null }];
}

/** The positions as text for a model and a search: one fact per line. */
export function positionsText(positions: readonly ExpertLookupPosition[]): string {
  return positions
    .map((entry) => {
      const head = [entry.title, entry.employer === null ? null : `at ${entry.employer}`]
        .filter((part) => part !== null)
        .join(' ');
      const facts = [
        entry.startDate === null ? null : `from ${entry.startDate}`,
        entry.location,
      ].filter((part) => part !== null);
      return [facts.length === 0 ? head : `${head} (${facts.join(', ')})`, entry.description]
        .filter((part) => part !== null && part !== '')
        .join('\n');
    })
    .join('\n\n');
}

const QUERY_LENGTH = 200;
/** A lead shorter than this names nothing to search for ("Team Leader."). */
const SHORTEST_LEAD = 25;

/**
 * What to search the web for to learn when the present work ends: the
 * sentence a profile opens its description of the work with, which is where a
 * project is named ("Project: Rehabilitation of … road, financed by …"). The
 * duties that follow are left out: measured on a real profile, a query that
 * carried them found the supervisor's own pages and missed the road agency's
 * page that states the planned completion. Null where the profile only names
 * an employer: a company is not a project.
 */
export function projectQuery(positions: readonly ExpertLookupPosition[]): string | null {
  const description = positions.find((entry) => entry.description !== null)?.description ?? null;
  if (description === null) {
    return null;
  }
  const [opening = ''] = description.split(/\n|(?<=[.!?])\s+(?=\p{Lu})/u);
  const lead = opening.trim().length < SHORTEST_LEAD ? description : opening;
  const said = lead
    .replace(/^\s*(?:project|loyiha|проект)\s*[:–-]\s*/iu, '')
    .replace(/\s+/gu, ' ')
    .trim()
    .slice(0, QUERY_LENGTH)
    .replace(/[\s.,;:]+$/u, '');
  return said === '' ? null : `${said} planned completion date`;
}

const STATUS: Readonly<Record<string, LookupEmailStatus>> = {
  valid: 'verified',
  invalid: 'invalid',
};

/** The address a find returned, with how its check ended; null for a miss. */
export function foundEmail(result: PeopleDataResult): ExpertLookupEmail | null {
  if (!result.ok) {
    return null;
  }
  const address = z.email().max(320).safeParse(result.output.email);
  return address.success
    ? {
        address: address.data.toLowerCase(),
        status: STATUS[result.verdict ?? ''] ?? 'unverified',
        provider: result.provider,
        confirmedBy: result.confirmedBy,
        // Known only once the employer's domain is: the lookup fills it in.
        atEmployer: null,
      }
    : null;
}
