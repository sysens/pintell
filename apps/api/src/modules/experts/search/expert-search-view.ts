import {
  type ErrorCode,
  errorCodeSchema,
  type ExpertDirectoryCard,
  type ExpertSearch,
  type ExpertSearchPosition,
  type ExpertSearchState,
  type LocalizedText,
  positionProfileOf,
  type StoredSearchPosition,
} from '@pintell/contracts';
import { joinPositionParts } from '@pintell/domain/compliance';
import {
  compareExpertFits,
  type ExpertProfileFacts,
  isStaffPool,
  scoreExpertFit,
} from '@pintell/domain/matching';

import type { SearchRecord } from './expert-searches.repository.js';

/** Experts shown per position: the best fits, not the whole seat. */
export const MATCHES_PER_POSITION = 5;

/** The error code a refused document's `last_error` opens with, if it is one. */
function refusalCode(lastError: string | null): ErrorCode | null {
  const parsed = errorCodeSchema.safeParse(lastError?.split(':')[0]?.trim());
  return parsed.success ? parsed.data : null;
}

/**
 * Where a search stands. Its reading has the last word; before the reading,
 * the document's own state says whether the bytes landed and gave text.
 */
export function searchState(
  record: Pick<SearchRecord, 'readAt' | 'failureCode' | 'status' | 'lastError'>,
): { readonly state: ExpertSearchState; readonly failureCode: ErrorCode | null } {
  if (record.readAt !== null) {
    return record.failureCode === null
      ? { state: 'ready', failureCode: null }
      : { state: 'failed', failureCode: record.failureCode };
  }
  switch (record.status) {
    case 'awaiting_upload':
      return { state: 'uploading', failureCode: null };
    case 'pending':
      return { state: 'processing', failureCode: null };
    case 'fetched':
      return { state: 'reading', failureCode: null };
    case 'rejected':
      return { state: 'failed', failureCode: refusalCode(record.lastError) ?? 'document_rejected' };
    case 'no_text':
    case 'access_denied':
    case 'unreachable':
      // A scan without a text layer, or a file no extractor could open.
      return { state: 'failed', failureCode: 'unsupported_document' };
  }
}

/** A position of a search as it is shown: joined from its parts, with an id. */
export type ShownPosition = StoredSearchPosition & { readonly id: string };

const keyRank = (position: StoredSearchPosition): number =>
  position.isKeyExpert === true ? 0 : position.isKeyExpert === null ? 1 : 2;

/**
 * The positions a search shows: only those whose quote was found in the
 * document, each stated once however many parts of the document state it
 * (domain `joinPositionParts`), without the pools a tender leaves unnamed.
 * Key experts first — they are scored by name and decide the proposal — and
 * otherwise in the document's own order.
 */
export function shownPositions(stored: readonly StoredSearchPosition[]): {
  readonly positions: ShownPosition[];
  readonly withheld: number;
} {
  const verified = stored.filter(
    (position) => position.grounding === 'verified' && position.evidenceQuote.trim() !== '',
  );
  const seats = joinPositionParts(verified)
    .rows.filter((position) => !isStaffPool(position.title))
    .map((position, place) => ({ position, place }))
    .sort(
      (left, right) => keyRank(left.position) - keyRank(right.position) || left.place - right.place,
    );
  return {
    positions: seats.map(({ position }, index) => ({ ...position, id: `p${index + 1}` })),
    withheld: stored.length - verified.length,
  };
}

export function toSearch(record: SearchRecord): ExpertSearch {
  const { state, failureCode } = searchState(record);
  return {
    id: record.id,
    title: record.title,
    filename: record.filename,
    state,
    failureCode,
    positionsFound: state === 'ready' ? shownPositions(record.positions).positions.length : 0,
    createdAt: record.createdAt.toISOString(),
  };
}

/** A directory seat with the experts who could fill it. */
export interface SeatPool {
  readonly seat: { readonly id: string; readonly slug: string; readonly name: LocalizedText };
  /** Everyone the seat holds; `cards` may be the most recently updated of them. */
  readonly total: number;
  readonly cards: readonly ExpertDirectoryCard[];
}

/** What a card shows that a position can be held against. */
export function profileOf(card: ExpertDirectoryCard): ExpertProfileFacts {
  const titles = [
    card.briefInfo,
    card.latestJob?.jobTitle?.name ?? null,
    ...card.jobs.map((job) => job.name),
  ];
  return {
    titles: titles.filter((title) => title !== null),
    experienceYears: card.experienceYears,
    degree: card.degree?.degree ?? null,
    languages: card.languages.map((entry) => entry.language.name),
  };
}

/**
 * A position with the experts of its seat who fit it best. Every candidate of
 * the pool is scored (domain `scoreExpertFit`); ties go to the name, so the
 * same search shows the same people in the same order.
 */
export function matchPosition(
  position: ShownPosition,
  pool: SeatPool | undefined,
): ExpertSearchPosition {
  const shown = {
    id: position.id,
    title: position.title,
    count: position.count,
    isMandatory: position.isMandatory,
    minimumQualifications: position.minimumQualifications,
    personMonths: position.personMonths,
    assessment: position.assessment,
    ...positionProfileOf(position),
    evidenceQuote: position.evidenceQuote,
  };
  if (pool === undefined) {
    return { ...shown, seat: null, matches: [], candidates: 0 };
  }
  const matches = pool.cards
    .map((expert) => ({ expert, fit: scoreExpertFit(position, profileOf(expert)) }))
    .sort(
      (left, right) =>
        compareExpertFits(left.fit, right.fit) ||
        left.expert.fullName.localeCompare(right.expert.fullName, 'en') ||
        left.expert.id.localeCompare(right.expert.id),
    )
    .slice(0, MATCHES_PER_POSITION)
    .map(({ expert, fit }) => ({
      expert,
      score: fit.score,
      coverage: fit.coverage,
      factors: [...fit.factors],
    }));
  return { ...shown, seat: pool.seat, matches, candidates: pool.total };
}
