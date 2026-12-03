import type { DocumentKind, DocumentStatus } from '@pintell/contracts';
import {
  type ComplianceDocumentRules,
  complianceDocumentRank,
  DEFAULT_COMPLIANCE_RULES,
  documentRoles,
  languageCopy,
  namesQualificationCriteria,
  type ReadingCandidate,
  readingOrder,
} from '@pintell/domain/compliance';

import {
  chunkDocument,
  type DocumentChunk,
  documentUnits,
  markersIn,
  selectChunks,
} from './document-chunks.js';

/**
 * L3 tuning, measured against the mirrored corpus. Each is a parameter of
 * `planDocument` rather than a constant because they are the axes an ablation
 * varies.
 */
export const DOCUMENT_DEFAULTS = {
  /**
   * Up to this many canonical characters (~100k tokens, about $0.50 on Opus 5)
   * the document is sent whole in one request. It is the text extractor's own
   * cap (`DEFAULT_MAX_TEXT_CHARS` in @pintell/documents), so a document the
   * harvester stored is read whole; chunking is left for a longer text. The
   * limit stood at 250,000 until a 180-page Request for Proposals was read at
   * a fifth of its text: twelve chunks of sixty-four, and a position stated in
   * any other was never seen. The chunk prefilter chooses by counting keyword
   * families, which makes a criterion phrased outside that vocabulary
   * invisible rather than wrong.
   */
  wholeDocumentChars: 400_000,
  /** Target chunk size (~1,500 tokens): resolution for the prefilter, but big enough to keep a table's heading. */
  chunkChars: 6_000,
  overlapUnits: 2,
  /** Covers a median document entirely; bounds the tail (the longest mirrored document makes 118 chunks). */
  maxChunks: 6,
  /**
   * Chunks read besides `maxChunks` because they state the key experts
   * (`CHUNK_ANCHORS`): the Data Sheet's points block (two chunks hold the
   * longest in the sample RFPs, twenty-one positions in two lists) and the
   * Terms of Reference's staffing section (six chunks in the longest).
   */
  maxPointsChunks: 3,
  maxStaffingChunks: 6,
  /** Two families separate a stated condition from prose that mentions a number. */
  minScore: 2,
} as const;

export type DocumentPlanOptions = { [K in keyof typeof DOCUMENT_DEFAULTS]: number };

export interface DocumentPlan {
  wholeDocument: boolean;
  documentChars: number;
  chunksTotal: number;
  /** The requests to make, in document order. Empty means "nothing worth reading". */
  selected: DocumentChunk[];
  selectedChars: number;
  /** True when the chunk cap, not the score, is what left chunks unread. */
  chunkCapReached: boolean;
}

/**
 * Decides how one document is read, before any money is spent. The
 * document-level skip (no qualification language anywhere) is kept in both
 * modes: it is what keeps expired share pages and pure scope-of-work TOR free.
 * Unlike the legacy code, a whole document that matches only one family is
 * still read — the score-1 fallback exists precisely for the short TOR that
 * states its qualification in one line, and those are the documents sent whole.
 */
export function planDocument(
  canonicalText: string,
  options: Partial<DocumentPlanOptions> = {},
): DocumentPlan {
  const settings = { ...DOCUMENT_DEFAULTS, ...options };
  const whole = canonicalText.length <= settings.wholeDocumentChars;
  const chunks: DocumentChunk[] = whole
    ? [
        {
          index: 1,
          total: 1,
          start: 0,
          end: canonicalText.length,
          text: canonicalText,
          markers: markersIn(canonicalText),
        },
      ]
    : chunkDocument(canonicalText, documentUnits(canonicalText), settings);
  const selected = selectChunks(chunks, {
    maxChunks: whole ? 1 : settings.maxChunks,
    minScore: settings.minScore,
    anchors: whole
      ? {}
      : { points: settings.maxPointsChunks, staffing: settings.maxStaffingChunks },
  });
  return {
    wholeDocument: whole,
    documentChars: canonicalText.length,
    chunksTotal: chunks.length,
    selected,
    selectedChars: selected.reduce((sum, chunk) => sum + chunk.text.length, 0),
    chunkCapReached:
      !whole && selected.length >= settings.maxChunks && chunks.length > selected.length,
  };
}

/** A document the worker can offer L3: mirrored or uploaded, with canonical text. */
export interface DocumentCandidate {
  id: string;
  kind: DocumentKind;
  status: DocumentStatus;
  /** Canonical text; empty when none was extracted. */
  text: string;
  /** Its title and file name, when known: one naming the qualification criteria is read first. */
  names?: readonly (string | null)[];
}

export const DOCUMENT_REFUSALS = [
  'not_fetched',
  'no_text_layer',
  'too_short',
  'empty_text',
  /** An RFP section while RFP_IN_TOR_COMPLIANCE is off. */
  'outside_compliance',
] as const;
export type DocumentRefusal = (typeof DOCUMENT_REFUSALS)[number];

/** Below this a fetch succeeded and produced a cover page, not a document. */
export const MIN_USEFUL_CHARS = 200;

/**
 * Whether a document must not be sent, in the harvester's own vocabulary. It
 * only reads the harvester's verdict; re-deciding "readable" here would put two
 * definitions in the codebase and the corpus statistics would stop matching
 * the extraction runs.
 */
export function documentRefusal(document: DocumentCandidate): DocumentRefusal | null {
  if (document.status === 'no_text') {
    return 'no_text_layer';
  }
  if (document.status !== 'fetched') {
    return 'not_fetched';
  }
  if (document.text.trim() === '') {
    return 'empty_text';
  }
  if (document.text.length < MIN_USEFUL_CHARS) {
    return 'too_short';
  }
  return null;
}

/** Most documents of one notice L3 reads. */
export const MAX_DOCUMENTS_PER_NOTICE = 3;

export interface NoticeDocumentSelection {
  selected: DocumentCandidate[];
  refused: { id: string; refusal: DocumentRefusal }[];
  /** Readable documents left out by the per-notice cap. */
  skipped: string[];
}

/**
 * The documents of one notice L3 should read, best first (`readingOrder`): the
 * one named as the qualification criteria, besides `maxDocuments`, then by kind
 * (`complianceDocumentRank`, the order extraction reads them in), then by
 * length, then by id so the choice is reproducible.
 */
export function selectNoticeDocuments(
  documents: readonly DocumentCandidate[],
  rules: ComplianceDocumentRules = DEFAULT_COMPLIANCE_RULES,
  maxDocuments = MAX_DOCUMENTS_PER_NOTICE,
): NoticeDocumentSelection {
  const refused: NoticeDocumentSelection['refused'] = [];
  const readable: (ReadingCandidate & { readonly document: DocumentCandidate })[] = [];
  for (const document of documents) {
    const rank = complianceDocumentRank(document.kind, rules);
    const refusal = rank === null ? 'outside_compliance' : documentRefusal(document);
    if (refusal === null && rank !== null) {
      readable.push({
        document,
        id: document.id,
        rank,
        size: document.text.length,
        qualificationCriteria: namesQualificationCriteria(document.names ?? []),
        copy: languageCopy(document.names ?? []),
        ...documentRoles(document.names ?? []),
      });
    } else if (refusal !== null) {
      refused.push({ id: document.id, refusal });
    }
  }
  const { selected, skipped } = readingOrder(readable, maxDocuments);
  return {
    selected: selected.map((entry) => entry.document),
    refused,
    skipped: skipped.map((entry) => entry.document.id),
  };
}
