import {
  awaitsTranscription,
  type ErrorCode,
  errorCodeSchema,
  type ExpertDirectoryCard,
  type ExpertSearch,
  type ExpertSearchDetail,
  type ExpertSearchPosition,
  type ExpertSearchState,
  type LocalizedText,
  positionProfileOf,
  type StoredSearchPosition,
  type TextSource,
} from '@pintell/contracts';
import { joinPositionParts } from '@pintell/domain/compliance';
import {
  compareExpertFits,
  type ExpertEngagement,
  expertFitScorer,
  type ExpertProfileFacts,
  type GroupWeights,
  isStaffPool,
} from '@pintell/domain/matching';

import type { CardParts } from '../expert-view.js';
import type { PositionChecks } from './expert-evidence.repository.js';
import { withEvidence } from './expert-evidence-view.js';
import type { SearchRecord } from './expert-searches.repository.js';

/** Experts shown per position: the best fits, not the whole seat. */
export const MATCHES_PER_POSITION = 10;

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
      // A scan queued for transcription is being read, page by page; any other
      // file without text is one no extractor could open.
      return awaitsTranscription(record)
        ? { state: 'reading', failureCode: null }
        : { state: 'failed', failureCode: 'unsupported_document' };
    case 'access_denied':
    case 'unreachable':
      return { state: 'failed', failureCode: 'unsupported_document' };
  }
}

/**
 * Where the text a search was read from comes from. For a scan the quotes
 * were matched against the model's transcription of its pages, which the
 * page has to say; a transcription with pages missing may lack positions.
 */
export function searchText(
  record: Pick<SearchRecord, 'textSource' | 'textIncomplete'>,
): Pick<ExpertSearchDetail, 'textSource' | 'textIncomplete'> {
  return {
    textSource: record.textSource,
    textIncomplete: record.textSource === 'transcribed' && record.textIncomplete,
  };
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
export function shownPositions(
  stored: readonly StoredSearchPosition[],
  textSource: TextSource | null = null,
): {
  readonly positions: ShownPosition[];
  readonly withheld: number;
} {
  // A scan read before quotes were checked a second time, or whose check broke:
  // its quotes are shown as not checked, never passed off as the file's own words.
  const unchecked = textSource === 'transcribed' ? { scanCheck: 'unchecked' as const } : {};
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
    positions: seats.map(({ position }, index) => ({
      ...unchecked,
      ...position,
      id: `p${index + 1}`,
    })),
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
  /** What each card sums up, row by row; an expert absent from it is known by the card alone. */
  readonly histories?: ReadonlyMap<string, ExpertHistory>;
}

/** What a card only sums up: every engagement, and what each degree is in. */
export interface ExpertHistory {
  readonly engagements: readonly ExpertEngagement[];
  readonly fieldsOfStudy: readonly string[];
}

const NO_HISTORY: ExpertHistory = { engagements: [], fieldsOfStudy: [] };

/** The history of every expert the rows of `parts` belong to. */
export function historiesOf(
  parts: Pick<CardParts, 'periods' | 'degrees'>,
): Map<string, ExpertHistory> {
  const histories = new Map<string, { engagements: ExpertEngagement[]; fieldsOfStudy: string[] }>();
  const of = (expertId: string) => {
    const known = histories.get(expertId);
    if (known !== undefined) {
      return known;
    }
    const opened = { engagements: [], fieldsOfStudy: [] };
    histories.set(expertId, opened);
    return opened;
  };
  for (const period of parts.periods) {
    of(period.expertId).engagements.push({
      title: period.jobName,
      region: period.regionName,
      startDate: period.startDate,
      endDate: period.endDate,
    });
  }
  for (const degree of parts.degrees) {
    if (degree.fieldOfStudy !== null && degree.fieldOfStudy.trim() !== '') {
      of(degree.expertId).fieldsOfStudy.push(degree.fieldOfStudy);
    }
  }
  return histories;
}

/** What a profile shows that a position can be held against. */
export function profileOf(
  card: ExpertDirectoryCard,
  history: ExpertHistory = NO_HISTORY,
): ExpertProfileFacts {
  const titles = [
    card.briefInfo,
    card.latestJob?.jobTitle?.name ?? null,
    ...card.jobs.map((job) => job.name),
  ];
  return {
    titles: titles.filter((title) => title !== null),
    experienceYears: card.experienceYears,
    degree: card.degree?.degree ?? null,
    fieldsOfStudy: [
      ...new Set([card.degree?.fieldOfStudy ?? null, ...history.fieldsOfStudy]),
    ].filter((field) => field !== null),
    languages: card.languages.map((entry) => ({
      name: entry.language.name,
      proficiency: entry.proficiency,
    })),
    engagements: history.engagements,
  };
}

/**
 * A position with the experts of its seat who fit it best. Every candidate of
 * the pool is scored (domain `expertFitScorer`); ties go to the name, so the
 * same search shows the same people in the same order. `today` is where an
 * ongoing engagement's years are counted to; `checks` is what an evidence
 * check found for these candidates (`withEvidence`); `weights` the
 * document's own weights of the fit's groups, where its Data Sheet gives them.
 */
export function matchPosition(
  position: ShownPosition,
  pool: SeatPool | undefined,
  options: {
    readonly today?: string;
    readonly checks?: PositionChecks;
    readonly weights?: GroupWeights;
  } = {},
): ExpertSearchPosition {
  const today = options.today ?? new Date().toISOString().slice(0, 10);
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
    scanCheck: position.scanCheck ?? null,
    confirmation: null,
  };
  if (pool === undefined) {
    return {
      ...shown,
      seat: null,
      candidates: 0,
      ...withEvidence(position, [], options.checks, options.weights),
    };
  }
  const fitOf = expertFitScorer(position, today, options.weights);
  const matches = pool.cards
    .map((expert) => ({ expert, fit: fitOf(profileOf(expert, pool.histories?.get(expert.id))) }))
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
      evidence: null,
    }));
  return {
    ...shown,
    seat: pool.seat,
    candidates: pool.total,
    ...withEvidence(position, matches, options.checks, options.weights),
  };
}
