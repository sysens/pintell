import { z } from 'zod';

/**
 * What a model call was made for, recorded on every call (`ai_calls`):
 * - `extraction`: reading a notice or a document into requirements (L2, L3, uploads).
 * - `chat`: an answer in the tender assistant.
 * - `tor_letter`: a ToR request letter.
 * - `classification`: a notice's category, when the rules were unsure.
 * - `search`: a web search for a team lead or a website (enrichment).
 * - `other`: a call made without a label.
 */
export const AI_FEATURES = [
  'extraction',
  'chat',
  'tor_letter',
  'classification',
  'search',
  'similarity',
  'other',
] as const;
export const aiFeatureSchema = z.enum(AI_FEATURES);
export type AiFeature = z.infer<typeof aiFeatureSchema>;

/** `ok`: an answer came back whole; `failed`: an error, a refusal or a cut-off answer. */
export const AI_CALL_STATUSES = ['ok', 'failed'] as const;
export const aiCallStatusSchema = z.enum(AI_CALL_STATUSES);
export type AiCallStatus = z.infer<typeof aiCallStatusSchema>;
