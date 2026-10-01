import type Anthropic from '@anthropic-ai/sdk';
import type { ChatRole, Locale } from '@pintell/contracts';

import type { ClaudeRequest } from '../core/claude-client.js';
import { DEFAULT_CLAUDE_MODEL, type ModelSettings } from '../core/models.js';
import { buildClaudeRequest } from '../core/request.js';
import { ANSWER_FORMAT } from './answer.js';
import { PASSAGE_MAX_CHARS } from './compress.js';
import {
  assembleSources,
  type ChatPassage,
  type ChatRecord,
  type ChatSource,
  renderSources,
} from './sources.js';
import { CHAT_SYSTEM_PROMPT, LANGUAGE_NAMES } from './system-prompt.js';

/**
 * Chat defaults. Room for one claim per source and adaptive thinking; the
 * route decides model and effort per question.
 */
export const CHAT_DEFAULTS: ModelSettings = {
  model: DEFAULT_CLAUDE_MODEL,
  effort: 'medium',
  maxTokens: 8_000,
  refusalFallback: true,
};

export interface ChatTurn {
  role: ChatRole;
  /** The turn's plain text, without citation numbers. */
  text: string;
}

/**
 * How much of the thread is replayed. Enough for a fragment ("and when does it
 * close?") to have a subject; bounded so a long thread cannot crowd out the
 * sources or grow the bill without limit.
 */
export interface HistoryPolicy {
  maxTurns: number;
  maxCharsPerTurn: number;
}

export const DEFAULT_HISTORY_POLICY: HistoryPolicy = { maxTurns: 6, maxCharsPerTurn: 2_000 };

export interface ChatRequestInput {
  question: string;
  /** Selected passages (see `selectPassages`), best first. */
  passages: readonly ChatPassage[];
  /** Live database facts, appended after the passages. */
  records: readonly ChatRecord[];
  /** The interface language: a tie-break only. The question's own language decides. */
  localeHint: Locale;
  history?: readonly ChatTurn[];
  historyPolicy?: HistoryPolicy;
  /** Model settings for this question, usually from `routeQuestion`. */
  settings?: Partial<ModelSettings>;
  maxPassageChars?: number;
}

export interface BuiltChatRequest {
  request: ClaudeRequest;
  /** What the claims' indices point into, in order. */
  sources: ChatSource[];
}

/**
 * Assembles one chat request. There must be something to answer from: with no
 * sources, asking a model to write anyway is how a system starts inventing
 * procurement facts, so the caller answers "nothing found" without a model.
 */
export function buildChatRequest(input: ChatRequestInput): BuiltChatRequest {
  const sources = assembleSources(input.passages, input.records);
  if (sources.length === 0) {
    throw new RangeError('No sources to answer from: reply without calling the model.');
  }
  const question = input.question.trim();
  const target = LANGUAGE_NAMES[input.localeHint];
  // Context first, then the question, then the language rule: the language
  // instruction is the one most often dropped, and last is where it is read.
  const content = `${renderSources(sources, input.maxPassageChars ?? PASSAGE_MAX_CHARS)}\n\nQuestion: ${question}\n\nAnswer in the language of the question above. If that is unclear, answer in ${target}.`;
  const request = buildClaudeRequest({
    settings: { ...CHAT_DEFAULTS, ...input.settings },
    system: CHAT_SYSTEM_PROMPT,
    messages: [
      ...priorTurns(input.history ?? [], input.historyPolicy ?? DEFAULT_HISTORY_POLICY),
      { role: 'user', content },
    ],
    format: ANSWER_FORMAT,
  });
  return { request, sources };
}

/**
 * Earlier turns as plain messages, newest last. Citation numbers never travel
 * with them: an index from turn three names a passage in turn three's list,
 * and beside turn five's list it would invite reuse of a number that now means
 * something else. The replay starts on a user turn, as the API requires.
 */
export function priorTurns(
  history: readonly ChatTurn[],
  policy: HistoryPolicy,
): Anthropic.Beta.BetaMessageParam[] {
  const turns = history
    .map((turn) => ({ role: turn.role, text: turn.text.trim().slice(0, policy.maxCharsPerTurn) }))
    .filter((turn) => turn.text !== '')
    .slice(-policy.maxTurns);
  const firstUser = turns.findIndex((turn) => turn.role === 'user');
  return firstUser === -1
    ? []
    : turns.slice(firstUser).map((turn) => ({ role: turn.role, content: turn.text }));
}
