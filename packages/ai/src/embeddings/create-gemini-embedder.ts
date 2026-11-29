import { GoogleGenAI } from '@google/genai';

import { GEMINI_API_VERSION } from '../core/gemini-api-version.js';
import {
  type EmbedderDependencies,
  GeminiEmbedder,
  type GeminiEmbedderOptions,
} from './gemini-embedder.js';

export interface CreateGeminiEmbedderInput {
  /** Empty or absent: the embedder is built without a client and reports `not_configured`. */
  apiKey?: string | undefined;
  options?: Partial<GeminiEmbedderOptions>;
  dependencies?: EmbedderDependencies;
}

/**
 * Builds the SDK client inside this package so the API and the worker can embed
 * without depending on `@google/genai` themselves — the SDK version stays owned
 * by one package.
 */
export function createGeminiEmbedder(input: CreateGeminiEmbedderInput): GeminiEmbedder {
  const apiKey = input.apiKey?.trim() ?? '';
  const client =
    apiKey === '' ? null : new GoogleGenAI({ apiKey, apiVersion: GEMINI_API_VERSION }).models;
  return new GeminiEmbedder(client, input.options, input.dependencies);
}
