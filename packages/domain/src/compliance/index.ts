// Engine: bids, evaluation, Kleene logic, traces.
export { bidOf, isJointVenture, leadMember, singleBid, type Bid, type BidMember } from './bid.js';
export { evaluateNode, type EvaluationContext } from './evaluate.js';
export { kleeneAnd, kleeneNot, kleeneOr } from './kleene.js';
export { minorDigits, type FxConversion, type FxRates } from './money.js';
export { datedFxRates, FX_MAX_AGE_DAYS, type DatedQuote } from './fx.js';
export { matchText, type TextMatch } from './text-match.js';
export {
  declaredResult,
  evaluateRequirement,
  isOpenCriterion,
  NO_FX,
  type EvaluableRequirement,
} from './requirement.js';
export {
  firstUnknownReason,
  traceChildren,
  type CountTrace,
  type DeclarationTrace,
  type DeclaredValue,
  type EvaluationMode,
  type EvaluationResult,
  type GroupTrace,
  type MemberTrace,
  type NotTrace,
  type RequirementTrace,
  type ScalarTrace,
  type TraceNode,
} from './trace.js';

// Assessment, scoring, reporting.
export {
  FIRM_ONLY_KEYS,
  INDIVIDUAL_ONLY_KEYS,
  notApplicableReason,
  type ApplicabilityInput,
  type BidderContext,
} from './applicability.js';
export {
  assess,
  assessmentStatus,
  summarise,
  type AssessableRequirement,
  type AssessedRequirement,
  type Assessment,
  type AssessOptions,
} from './assessment.js';
export {
  DEFAULT_IMPORTANCE,
  IMPORTANCE_WEIGHTS,
  importanceLevel,
  scoreRows,
  weightOf,
  type LevelWeights,
  type ReadinessScore,
  type ScoreRow,
} from './scoring.js';
export { missingInputs, type MissingInput } from './missing-inputs.js';
export {
  assessmentPayload,
  NO_EXCLUSIONS,
  requirementPayload,
  type AssessmentPayload,
  type ExcludedCounts,
  type RequirementPayload,
  type ScorePayload,
} from './reporting.js';

// Rendering.
export {
  describe,
  type Description,
  type DescriptionKeyword,
  type DescriptionToken,
} from './describe.js';
export { explainAssessment, traceDetail, traceLines } from './explain.js';
export { formatValue, OPERATOR_SYMBOLS } from './format.js';

// Boundary validation and grounding.
export {
  expressionDepth,
  MAX_EXPRESSION_DEPTH,
  validateEvaluationCriterion,
  validateExpertPosition,
  validateExpression,
  validateRequiredDocument,
  validateRequirementDraft,
  type Validation,
  type ValidationIssue,
} from './validate.js';
export {
  groundingRate,
  isUsable,
  positionRequoter,
  sourceVerifier,
  verifyQuote,
  type GroundingRate,
  type GroundingVerdict,
  type PositionRequoter,
  type QuoteVerdict,
} from './grounding.js';
export { criterionFingerprint } from './fingerprint.js';
export { numberKey, quotedNumbers } from './quote-numbers.js';
export { expressionNumbers, ungroundedNumbers } from './value-grounding.js';
export {
  offVocabularyNames,
  PROFILE_VOCABULARY,
  profileVocabulary,
  type ProfileVocabulary,
} from './vocabulary.js';

// Extraction: L1 rules and the layer pipeline.
export { extractL1, type L1Options } from './l1/extract.js';
export {
  layerResult,
  mergeLayerResults,
  NO_USAGE,
  type ExtractionDocument,
  type LayerProposal,
  type LayerResult,
  type LayerUsage,
} from './pipeline/contract.js';
export {
  defaultLayers,
  L3_MAX_DOCUMENTS,
  LAYER_ORDER,
  layerLabel,
  normaliseLayers,
  orderDocuments,
  complianceDocumentRank,
  type ComplianceDocumentRules,
  DEFAULT_COMPLIANCE_RULES,
  requirementSection,
  isTermsDocument,
  type LayerSelection,
} from './pipeline/layers.js';
export {
  languageCopy,
  type LanguageCopy,
  namesQualificationCriteria,
  QUALIFICATION_CRITERIA_EXTRA,
  type ReadingCandidate,
  readingOrder,
} from './pipeline/reading-order.js';
export { documentRoles, type DocumentRoles } from './pipeline/document-roles.js';
export type {
  AcceptedItem,
  AcceptedRequirement,
  LedgerSeeds,
  Rejection,
} from './pipeline/ledger.js';
export {
  runExtraction,
  type ExtractionOutcome,
  type ExtractionRequest,
  type LayerCall,
  type LayerReport,
  type LayerRunner,
  type ModelLayer,
} from './pipeline/run.js';
export {
  establishedKeys,
  establishedSeeds,
  isAlreadyRead,
  isCompletedRun,
  type EstablishedSeeds,
  type LayerPlan,
  layerPlan,
  layersToRead,
  MAX_ATTEMPTS,
  pendingDecision,
  type PendingDecision,
  type ReadState,
  type RunRecord,
} from './pipeline/already-read.js';
export {
  analysisState,
  type AnalysisInputs,
  hasModelRead,
  QUEUED_STALE_MS,
  RUNNING_STALE_MS,
} from './pipeline/analysis-state.js';
export {
  selectDisplayRequirements,
  type DisplaySelection,
  type StoredRequirementRow,
  type StoredRow,
} from './pipeline/display.js';
export {
  joinPositionParts,
  type PositionFacts,
  type PositionPart,
  seatName,
  selectDisplayPositions,
  type StoredPositionRow,
} from './pipeline/display-positions.js';
export {
  isAwaitingReview,
  selectRequirements,
  type AssessableRow,
  type CandidateRequirement,
  type RequirementExclusions,
  type RequirementSelection,
} from './pipeline/selection.js';

// Source viewer.
export {
  Locator,
  locateAll,
  SPAN_INDEX_LIMITS,
  type PieceHit,
  type SpanLine,
} from './viewer/locator.js';
export {
  chooseSource,
  MAX_SOURCE_CANDIDATES,
  SourceCandidate,
  sourceInputs,
  type RangeHit,
  type SourceBlock,
  type SourceDocument,
  type SourceInput,
  type SourceKind,
} from './viewer/source.js';
export {
  EMPTY_SOURCE,
  needsPageIndex,
  sourcePayload,
  type EvidenceRow,
  type PageIndex,
  type SourcePayload,
  type SourceProblem,
} from './viewer/payload.js';
export { type AssessmentRules, m3Rules } from './m3-rules.js';
export { type FactOptions, isVerifiedRecord, scalarFact, type ScalarFact } from './facts.js';
export { type ProfileIssue, type ProfileIssueCode, profileIssues } from './profile-validation.js';

// Gates and the decision card (M3 §4).
export { BANK_ELIGIBILITY, BANK_REGISTRATION, MEMBERS_REVIEWED_ON } from './gates/bank-members.js';
export { combineMemberGates } from './gates/combine.js';
export { countryCode } from './gates/countries.js';
export { type CardCriterion, decisionCard, type DecisionInput } from './gates/decision.js';
export { decisionRadar } from './gates/decision-radar.js';
export {
  type GateInput,
  type GateScreening,
  SCREENING_FRESH_DAYS,
  systemGates,
} from './gates/gates.js';
export {
  REGISTRATION_CHECK_DAYS,
  registrationCheckStale,
  type StaleFact,
  staleFacts,
} from './freshness.js';

// Similarity judgements (M3 §4.3): a reader settles open "similar work" in the firm's favour only.
export { SIMILARITY_FIELDS, similarityKey } from './similarity-key.js';
export {
  MAX_SIMILARITY_CANDIDATES,
  type SimilarityCandidate,
  similarityCandidates,
} from './similarity.js';

// The M3 gold-set evaluation (M3 §6): the engine against a subject-matter reader.
export {
  extractionMetrics,
  type GoldCase,
  type GoldCriterion,
  type GoldVerdict,
  goldVerdicts,
  type LabelledKey,
  M3_TARGETS,
  type VerdictMetrics,
  verdictMetrics,
} from './evaluation/m3-metrics.js';

// Sanctions screening (M3 §5): a close name is for review, never a finding.
export { nameKey, nameSimilarity } from './sanctions/names.js';
export {
  MAX_SCREENED_NAMES,
  POSSIBLE_MATCH_SCORE,
  type PreparedEntry,
  prepareSanctions,
  profileNames,
  type SanctionsEntry,
  screenable,
  type ScreeningMatch,
  screenNames,
} from './sanctions/screen.js';
