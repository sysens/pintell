/**
 * Model access for the worker and the API: the Claude client seam, request
 * assembly, cost accounting and failure reasons shared by every feature, plus
 * the ToR request letter. Feature areas have their own entry points:
 * `@pintell/ai/extraction`, `/chat`, `/embeddings`, `/enrichment`, `/rerank`,
 * `/transcription`.
 */
export {
  callClaude,
  type CallMeta,
  type CallOptions,
  type ClaudeCallResult,
  classifySdkError,
  describeCall,
  messageText,
} from './core/claude-call.js';
export {
  type ClaudeClient,
  type ClaudeClientOptions,
  createClaudeClient,
  createClaudeClientFromOptions,
  type ClaudeMessage,
  type ClaudeRequest,
  type ClaudeSendOptions,
  TextListenerError,
} from './core/claude-client.js';
export { type AiCallRecord, type AiCallSink, withCallRecorder } from './core/call-recorder.js';
export {
  type ClaudeAccess,
  claudeRoute,
  type ClaudeRoute,
  createConfiguredClaudeClient,
} from './core/client-factory.js';
export {
  createGatewayClaudeClient,
  type GatewayClientOptions,
} from './core/gateway/gateway-client.js';
export { UnsupportedGatewayRequestError } from './core/gateway/gateway-request.js';
export {
  addUsage,
  costOfLines,
  estimateCost,
  MODEL_PRICES,
  type ModelPrice,
  priceFor,
  publishGatewayPrices,
  type TokenUsage,
  totalInputTokens,
  type UsageLine,
  usageLines,
  ZERO_USAGE,
} from './core/cost.js';
export {
  AI_FAILURE_REASONS,
  type AiFailure,
  type AiFailureReason,
  isTransientFailure,
  TRANSIENT_FAILURE_REASONS,
} from './core/failure.js';
export {
  DEFAULT_CLAUDE_MODEL,
  type Effort,
  matchModelKey,
  type ModelSettings,
  modelSettings,
  REFUSAL_FALLBACK_BETA,
  supportsAdaptiveThinking,
  supportsEffort,
  supportsRefusalFallback,
} from './core/models.js';
export {
  GRAMMAR_WEIGHT_BUDGET,
  GRAMMAR_WEIGHT_LIMIT,
  grammarWeight,
} from './core/grammar-weight.js';
export { buildClaudeRequest, type RequestParts } from './core/request.js';
export { parseJsonAnswer, type ParseResult } from './core/structured-output.js';
export { type StructuredSchema, toStructuredSchema } from './core/structured-schema.js';
export {
  buildTorLetterRequest,
  letterFacts,
  placeholdersIn,
  streamTorRequestLetter,
  type TorLetter,
  TOR_LETTER_DEFAULTS,
  type TorLetterInput,
  type TorLetterNotice,
  type TorLetterResult,
  type TorLetterSender,
} from './letters/tor-letter.js';
export {
  PLACEHOLDERS,
  type RequestedDocuments,
  TOR_LETTER_PROMPT_VERSION,
  TOR_LETTER_SYSTEM_PROMPT,
} from './letters/tor-letter-prompt.js';
export {
  cleanLines,
  type EvidenceProfile,
  quoteFound,
  renderProfile,
} from './evidence/profile-text.js';
export {
  EVIDENCE_DEFAULTS,
  EVIDENCE_PROMPT_VERSION,
  EVIDENCE_SYSTEM_PROMPT,
  type EvidenceFinding,
  EvidenceReader,
  type EvidenceRequest,
  type EvidenceRequirement,
  type EvidenceResult,
  verifiedFindings,
} from './evidence/reader.js';
export {
  PROJECT_DEFAULTS,
  PROJECT_PROMPT_VERSION,
  PROJECT_SYSTEM_PROMPT,
  type ProjectFinding,
  ProjectReader,
  type ProjectRequest,
  type ProjectResult,
  type ProjectSearchResult,
  verifiedProject,
} from './lookup/project-reader.js';
export {
  SIMILARITY_DEFAULTS,
  SIMILARITY_PROMPT_VERSION,
  SIMILARITY_SYSTEM_PROMPT,
  type SimilarityJudgement,
  SimilarityJudge,
  type SimilarityRecord,
  type SimilarityRequest,
  type SimilarityResult,
} from './similarity/judge.js';
