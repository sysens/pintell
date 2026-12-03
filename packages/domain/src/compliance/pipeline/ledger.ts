import type {
  EvaluationCriterionDraft,
  ExpertPositionDraft,
  ExtractionLayer,
  RequiredDocumentDraft,
  RequirementDraft,
} from '@pintell/contracts';

import { sourceVerifier, type GroundingVerdict, type QuoteVerdict } from '../grounding.js';
import {
  validateEvaluationCriterion,
  validateExpertPosition,
  validateRequiredDocument,
  validateRequirementDraft,
  type Validation,
  type ValidationIssue,
} from '../validate.js';
import { ungroundedNumbers } from '../value-grounding.js';
import { offVocabularyNames } from '../vocabulary.js';
import type { ExtractionDocument, LayerProposal } from './contract.js';
import { CriteriaSeen } from './declared-criteria.js';
import { PeriodLines } from './period-lines.js';
import { requotePositions } from './position-quotes.js';

/** A proposal that passed the boundary, with the grounding it earned. */
export interface AcceptedItem<T> {
  readonly layer: ExtractionLayer;
  readonly draft: T;
  /** `not_found` and `value_mismatch` rows are stored — the error rates are measured on them — and withheld from vendors. */
  readonly grounding: GroundingVerdict;
  /** Null when the quote was checked against the notice body. */
  readonly sourceDocumentId: string | null;
}

/** A requirement that passed the boundary, with what a profile can answer of it. */
export interface AcceptedRequirement extends AcceptedItem<RequirementDraft> {
  /** Names in the tree no profile field holds (`vocabulary.ts`); empty when a profile can decide it. */
  readonly offVocabulary: readonly string[];
  /** Numbers of the tree its quote does not state — why a row is `value_mismatch`. */
  readonly ungroundedNumbers: readonly number[];
}

/** A proposal refused at the boundary, kept so the malformed rate per layer is measurable. */
export interface Rejection {
  readonly layer: ExtractionLayer;
  readonly kind: 'requirement' | 'expert' | 'evaluation_criterion' | 'required_document';
  readonly key: string | null;
  readonly issues: readonly ValidationIssue[];
}

/** Keys an earlier pass established, by how they were read. */
export interface LedgerSeeds {
  /** Read by a model (or kept from a pass this one does not repeat): no layer looks again. */
  readonly keys?: Iterable<string> | undefined;
  /** Read by rule from the notice body: the notice layer skips them, a document does not. */
  readonly ruleKeys?: Iterable<string> | undefined;
}

interface Established {
  /** The layer of this pass that established the key; null for a seed. */
  readonly layer: ExtractionLayer | null;
  readonly byRule: boolean;
}

/**
 * What one extraction pass has accepted so far, and the rules for accepting
 * more. Keys forwarded to later layers are those **established** — accepted
 * and verified. A key an earlier layer proposed but the boundary refused, or
 * whose quote or numbers were not found, is still missing, and asking the
 * next layer for it is the point of having one. (The legacy pipeline
 * forwarded ungrounded keys too, so a hallucinated L2 row stopped L3 looking
 * for the real one.)
 *
 * A key the rules read from the notice binds the notice layer only. The
 * notice states a threshold; the Terms of Reference or Section III state who
 * in a joint venture must meet it and what the alternatives are, so a
 * document is asked for the key again and its verified reading replaces the
 * rule's rows of this pass.
 *
 * Several criteria may share a key ("three contracts in roads", "two in
 * bridges"): one layer's rows are told apart by their tree, not their key.
 */
export class ExtractionLedger {
  readonly requirements: AcceptedRequirement[] = [];
  readonly experts: AcceptedItem<ExpertPositionDraft>[] = [];
  readonly evaluationCriteria: AcceptedItem<EvaluationCriterionDraft>[] = [];
  readonly requiredDocuments: AcceptedItem<RequiredDocumentDraft>[] = [];
  readonly rejections: Rejection[] = [];
  /** Proposals a settled reading already covers — two layers agreeing, the expected case. */
  superseded = 0;
  /** Positions kept under the stretch of their quote the source holds (`requotePositions`). */
  requoted = 0;

  private readonly established = new Map<string, Established>();
  private readonly seen: CriteriaSeen;
  private readonly verifiers = new Map<string, (quote: string) => QuoteVerdict>();
  private readonly texts: ReadonlyMap<string, string>;
  private readonly periods: PeriodLines;

  constructor(
    private readonly noticeBody: string,
    documents: readonly ExtractionDocument[],
    seeds: LedgerSeeds = {},
    /** The notice's publication year, which grounds a year floor read from "the last N years". */
    private readonly referenceYear: number | null = null,
  ) {
    for (const key of seeds.ruleKeys ?? []) {
      this.established.set(key, { layer: null, byRule: true });
    }
    for (const key of seeds.keys ?? []) {
      this.established.set(key, { layer: null, byRule: false });
    }
    this.texts = new Map(documents.map((document) => [document.id, document.text]));
    this.periods = new PeriodLines(this.texts);
    this.seen = new CriteriaSeen(
      new Set(
        documents.filter((document) => document.qualificationCriteria === true).map(({ id }) => id),
      ),
    );
  }

  /** Keys `layer` need not look for: every settled key, except rule-read ones for a document. */
  establishedKeys(layer: ExtractionLayer = 'L2'): ReadonlySet<string> {
    const keys = new Set<string>();
    for (const [key, entry] of this.established) {
      if (layer !== 'L3' || !entry.byRule) {
        keys.add(key);
      }
    }
    return keys;
  }

  /**
   * The source a quote must be found in: the cited document when it is one
   * this pass holds, else the notice body. An unknown document id falls back
   * to the notice, where a quote copied out of a PDF will not be found — the
   * conservative direction: unverifiable is withheld, never trusted.
   */
  private ground(quote: string, sourceDocumentId: string | null): [QuoteVerdict, string | null] {
    const documentId =
      sourceDocumentId !== null && this.texts.has(sourceDocumentId) ? sourceDocumentId : null;
    const cacheKey = documentId ?? '';
    let verify = this.verifiers.get(cacheKey);
    if (verify === undefined) {
      verify = sourceVerifier(documentId === null ? this.noticeBody : this.texts.get(documentId));
      this.verifiers.set(cacheKey, verify);
    }
    return [verify(quote), documentId];
  }

  /** A document reading of a key the rules read; only such a reading replaces rule rows. */
  private overridesRule(layer: ExtractionLayer, key: string): boolean {
    return layer === 'L3' && this.established.get(key)?.byRule === true;
  }

  /** Whether a proposal restates a key an earlier reading settled (the same layer may add criteria). */
  private restates(layer: ExtractionLayer, key: string): boolean {
    const entry = this.established.get(key);
    return entry !== undefined && entry.layer !== layer && !this.overridesRule(layer, key);
  }

  acceptRequirements(
    layer: ExtractionLayer,
    proposals: readonly LayerProposal<RequirementDraft>[],
  ): void {
    for (const proposal of proposals) {
      if (this.restates(layer, proposal.draft.key)) {
        this.superseded += 1;
        continue;
      }
      const checked = validateRequirementDraft(proposal.draft);
      if (!checked.ok) {
        this.rejections.push({
          layer,
          kind: 'requirement',
          key: proposal.draft.key,
          issues: checked.issues,
        });
        continue;
      }
      // One row per criterion per pass: the same key and tree read twice is one row.
      const replaces = this.overridesRule(layer, checked.value.key);
      const draft = this.seen.admit(checked.value, proposal.sourceDocumentId, replaces);
      if (draft === null) {
        this.superseded += 1;
        continue;
      }
      const [quote, sourceDocumentId] = this.ground(draft.evidenceQuote, proposal.sourceDocumentId);
      // A rule quotes the very sentence it parsed; only a model can drift from its quote.
      // The period line of the quote's table grounds its years (`period-lines.ts`).
      const missing =
        quote === 'verified' && layer !== 'L1'
          ? ungroundedNumbers(
              draft.expression,
              draft.evidenceQuote,
              this.referenceYear,
              this.periods.of(sourceDocumentId, draft.evidenceQuote),
            )
          : [];
      const grounding: GroundingVerdict =
        quote === 'verified' && missing.length > 0 ? 'value_mismatch' : quote;
      if (grounding === 'verified') {
        this.establish(layer, draft.key);
      }
      this.requirements.push({
        layer,
        draft,
        grounding,
        sourceDocumentId,
        offVocabulary: offVocabularyNames(draft.expression),
        ungroundedNumbers: missing,
      });
    }
  }

  /** A verified reading settles its key; a document's reading replaces the rule rows of this pass. */
  private establish(layer: ExtractionLayer, key: string): void {
    if (this.overridesRule(layer, key)) {
      for (let index = this.requirements.length - 1; index >= 0; index -= 1) {
        const item = this.requirements[index];
        if (item?.layer === 'L1' && item.draft.key === key) {
          this.requirements.splice(index, 1);
          this.superseded += 1;
        }
      }
    }
    if (this.established.get(key)?.layer !== layer) {
      this.established.set(key, { layer, byRule: layer === 'L1' });
    }
  }

  acceptExperts(
    layer: ExtractionLayer,
    proposals: readonly LayerProposal<ExpertPositionDraft>[],
  ): void {
    const sourceOf = (id: string | null) =>
      (id === null ? null : this.texts.get(id)) ?? this.noticeBody;
    const read = requotePositions(proposals, sourceOf);
    this.requoted += read.requoted;
    this.acceptPlain(layer, 'expert', read.proposals, validateExpertPosition, this.experts);
  }

  acceptEvaluationCriteria(
    layer: ExtractionLayer,
    proposals: readonly LayerProposal<EvaluationCriterionDraft>[],
  ): void {
    this.acceptPlain(
      layer,
      'evaluation_criterion',
      proposals,
      validateEvaluationCriterion,
      this.evaluationCriteria,
    );
  }

  acceptRequiredDocuments(
    layer: ExtractionLayer,
    proposals: readonly LayerProposal<RequiredDocumentDraft>[],
  ): void {
    this.acceptPlain(
      layer,
      'required_document',
      proposals,
      validateRequiredDocument,
      this.requiredDocuments,
    );
  }

  private acceptPlain<T extends { readonly evidenceQuote: string }>(
    layer: ExtractionLayer,
    kind: Rejection['kind'],
    proposals: readonly LayerProposal<T>[],
    validate: (draft: T) => Validation<T>,
    into: AcceptedItem<T>[],
  ): void {
    for (const proposal of proposals) {
      const checked = validate(proposal.draft);
      if (!checked.ok) {
        this.rejections.push({ layer, kind, key: null, issues: checked.issues });
        continue;
      }
      const [grounding, sourceDocumentId] = this.ground(
        checked.value.evidenceQuote,
        proposal.sourceDocumentId,
      );
      into.push({ layer, draft: checked.value, grounding, sourceDocumentId });
    }
  }

  /** Whether the pass produced anything at all — the test for a failed run. */
  isEmpty(): boolean {
    return (
      this.requirements.length === 0 &&
      this.experts.length === 0 &&
      this.evaluationCriteria.length === 0 &&
      this.requiredDocuments.length === 0
    );
  }
}
