import type { Reranker } from '@pintell/ai/rerank';
import type { CachedAnswer } from '@pintell/search';
import type { EnvSource } from '@pintell/server-kit';

import { silentLog } from '../../../common/logging/log-sink.js';
import { loadModelConfig } from '../../models/model-config.js';
import { ModelRuntime, type SearchTermsFn } from '../../models/model-runtime.js';
import { QuotaLedger, type ScriptedClaude } from '../../models/testing/claude-fakes.js';
import { FixedRadar } from '../../radar/testing/radar-fakes.js';
import { ChatMemory } from '../chat-memory.service.js';
import { ChatOrchestrator } from '../chat-orchestrator.js';
import type { PreparedTurn } from '../chat-turn.js';
import { ChatWriter } from '../chat-writer.js';
import {
  FakeAnswerCache,
  FakeConversations,
  FakeRecords,
  FakeRetriever,
  hit,
} from './chat-fakes.js';

export const PASSAGE_ID = '66666666-6666-4666-8666-666666666666';

/** A model reply with one supported claim and one citing a passage that was never shown. */
export const ANSWER = JSON.stringify({
  claims: [
    { text: 'The bid security is USD 10,000.', sources: [0] },
    { text: 'An invented sentence.', sources: [7] },
  ],
});

/** An exact answer-cache hit for the harness's question. */
export function cachedAnswer(): CachedAnswer {
  return {
    claims: [{ text: 'Cached sentence.', sourceIndexes: [0] }],
    sources: [
      {
        index: 0,
        type: 'notice',
        noticeId: 'OP00001',
        documentId: null,
        chunkId: PASSAGE_ID,
        title: 'Notice',
        page: null,
        snippet: 'Bid security',
        citation: { kind: 'text', chunkId: PASSAGE_ID, documentId: null, start: 0, end: 12 },
      },
    ],
    tier: 'exact',
    similarity: 1,
    question: 'What is the bid security?',
    ageSeconds: 30,
    model: 'claude-opus-5',
  };
}

/** The orchestrator over fakes, with the quota as a ledger. */
export interface ChatHarness {
  readonly retriever: FakeRetriever;
  readonly cache: FakeAnswerCache;
  readonly records: FakeRecords;
  /** The scoped tender's radar; `unsupported` unless a test sets it. */
  readonly radar: FixedRadar;
  readonly conversations: FakeConversations;
  readonly ledger: QuotaLedger;
  orchestrator(
    claude: ScriptedClaude | null,
    options?: { reranker?: Reranker; env?: EnvSource; searchTerms?: SearchTermsFn },
  ): ChatOrchestrator;
  /** A first question scoped to OP00001; a null client is a deployment without a model. */
  turn(claude: ScriptedClaude | null, overrides?: Partial<PreparedTurn>): PreparedTurn;
}

export function chatHarness(): ChatHarness {
  const retriever = new FakeRetriever();
  const cache = new FakeAnswerCache();
  const records = new FakeRecords();
  const radar = new FixedRadar();
  radar.response = { state: 'unsupported' };
  const conversations = new FakeConversations();
  const ledger = new QuotaLedger();
  retriever.response = {
    ...retriever.response,
    hits: [hit(PASSAGE_ID, 'OP00001', 'Bid security: USD 10,000.')],
  };
  return {
    retriever,
    cache,
    records,
    radar,
    conversations,
    ledger,
    orchestrator(claude, options = {}) {
      const runtime = new ModelRuntime(
        loadModelConfig(options.env ?? {}),
        claude,
        null,
        options.reranker ?? null,
        options.searchTerms ?? null,
      );
      const memory = new ChatMemory(cache, conversations, silentLog);
      return new ChatOrchestrator(
        runtime,
        retriever,
        records,
        radar,
        memory,
        new ChatWriter(runtime, ledger, memory, silentLog),
        silentLog,
      );
    },
    turn(claude, overrides = {}) {
      return {
        userId: 'user_1',
        organizationId: 'org_1',
        body: { question: 'What is the bid security?', locale: 'en', noticeId: 'OP00001' },
        noticeId: 'OP00001',
        conversation: null,
        history: [],
        client: claude,
        promptTokens: 1000,
        askedAt: new Date('2026-09-24T10:00:00Z'),
        ...overrides,
      };
    },
  };
}
