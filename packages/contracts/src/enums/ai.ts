import { z } from 'zod';

/**
 * What a model call was made for, recorded on every call (`ai_calls`):
 * - `extraction`: reading a notice or a document into requirements (L2, L3, uploads).
 * - `transcription`: turning the pages of a scanned upload into its text, before it is read, and
 *   the second reading of its quotes; paid from the organization's token budget.
 * - `public_transcription`: the same for a public scan (a tender's own document), held against
 *   the public spend ceilings, which count these calls.
 * - `chat`: an answer in the tender assistant.
 * - `tor_letter`: a ToR request letter.
 * - `classification`: a notice's category, when the rules were unsure.
 * - `search`: a web search for a team lead or a website (enrichment).
 * - `expert_evidence`: reading a directory profile against a position's requirements
 *   (the evidence check of an expert search).
 * - `expert_lookup`: reading web search results for when the project an expert works on ends
 *   (the lookup of an expert's present work).
 * - `other`: a call made without a label.
 */
export const AI_FEATURES = [
  'extraction',
  'transcription',
  'public_transcription',
  'chat',
  'tor_letter',
  'classification',
  'search',
  'similarity',
  'expert_evidence',
  'expert_lookup',
  'other',
] as const;
export const aiFeatureSchema = z.enum(AI_FEATURES);
export type AiFeature = z.infer<typeof aiFeatureSchema>;

/** `ok`: an answer came back whole; `failed`: an error, a refusal or a cut-off answer. */
export const AI_CALL_STATUSES = ['ok', 'failed'] as const;
export const aiCallStatusSchema = z.enum(AI_CALL_STATUSES);
export type AiCallStatus = z.infer<typeof aiCallStatusSchema>;
