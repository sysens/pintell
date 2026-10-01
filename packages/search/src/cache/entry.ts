import {
  ANSWER_CACHE_TTL_SECONDS,
  answerCacheScope,
  ANSWER_CACHE_VERSION,
  cacheableCopy,
  type ChatSource as ModelSource,
  exactAnswerCacheKey,
  isCacheableAnswer,
  isUsableCacheEntry,
  normaliseQuestion,
} from '@pintell/ai/chat';
import {
  type ChatClaim,
  chatMessageSchema,
  type ChatSource,
  type JsonObject,
  type Locale,
} from '@pintell/contracts';

/** The bucket a question is matched in: exact equality, never fuzzy. */
export interface AnswerScope {
  locale: Locale;
  noticeId: string | null;
  category: string | null;
}

export interface CacheKeys {
  /** `answerCacheScope`: locale, notice and category in one comparable string. */
  scopeKey: string;
  /** The exact tier's key: normalised question within the scope, stamped with the cache version. */
  questionHash: string;
  questionNormalized: string;
}

export function cacheKeys(question: string, scope: AnswerScope): CacheKeys {
  const scopeKey = answerCacheScope(scope);
  return {
    scopeKey,
    questionHash: exactAnswerCacheKey(question, scopeKey),
    questionNormalized: normaliseQuestion(question),
  };
}

/** An answer as the chat produced it, in the stored (contracts) shapes. */
export interface AnswerToCache {
  /** False for a follow-up, whose words do not identify it — the thread does. */
  standalone: boolean;
  /** Whether any passage came from an organization's own upload; such answers are never shared. */
  readsPrivate: boolean;
  degradedReason: string | null;
  claims: readonly ChatClaim[];
  sources: readonly ChatSource[];
}

export interface CachedPayload {
  claims: ChatClaim[];
  sources: ChatSource[];
}

/** The stored question is for audit ("what was matched"), not for matching. */
export const QUESTION_MAX_CHARS = 600;

function modelSourceOf(source: ChatSource): ModelSource {
  if (source.type === 'record') {
    return {
      kind: 'record',
      id: `record:${String(source.index)}`,
      noticeId: source.noticeId,
      title: source.title,
      content: source.snippet,
    };
  }
  return {
    kind: 'passage',
    id: source.chunkId ?? `source:${String(source.index)}`,
    noticeId: source.noticeId,
    title: source.title,
    content: source.snippet,
    sourceType: source.type,
    tenderOpen: null,
  };
}

/**
 * What may be stored of an answer, decided by the ai package's cache rules
 * (never a follow-up, an answer read from a private upload, a degraded or
 * empty answer, or one citing a record —
 * "22 tenders are open" is true for a minute). Uncited records are removed and
 * the citations renumbered, so a later hit never shows a stale count. Null
 * when nothing may be stored.
 */
export function cacheablePayload(answer: AnswerToCache): CachedPayload | null {
  const views = new Map<ModelSource, ChatSource>();
  const sources = answer.sources.map((source) => {
    const model = modelSourceOf(source);
    views.set(model, source);
    return model;
  });
  const candidate = {
    standalone: answer.standalone,
    readsPrivate: answer.readsPrivate,
    degradedReason: answer.degradedReason,
    claims: answer.claims.map((claim) => ({ text: claim.text, sources: [...claim.sourceIndexes] })),
    sources,
  };
  if (!isCacheableAnswer(candidate)) {
    return null;
  }
  const copy = cacheableCopy(candidate);
  const kept: ChatSource[] = [];
  for (const [index, model] of copy.sources.entries()) {
    const view = views.get(model);
    if (view === undefined) {
      throw new Error('cacheableCopy returned a source it was not given');
    }
    kept.push({ ...view, index });
  }
  const claims = copy.claims
    .filter((claim) => claim.sources.length > 0)
    .map((claim) => ({ text: claim.text, sourceIndexes: claim.sources }));
  return claims.length === 0 || kept.length === 0 ? null : { claims, sources: kept };
}

/**
 * Claims and sources travel as one value: a claim's citations are indices into
 * its own source list, so yesterday's claims beside today's passages would
 * renumber every badge.
 */
export function storedAnswer(
  question: string,
  payload: { readonly claims: readonly ChatClaim[]; readonly sources: readonly ChatSource[] },
): JsonObject {
  return {
    version: ANSWER_CACHE_VERSION,
    question: question.trim().slice(0, QUESTION_MAX_CHARS),
    claims: [...payload.claims],
    sources: [...payload.sources],
  };
}

const storedAnswerSchema = chatMessageSchema.pick({ claims: true, sources: true });

/**
 * A stored answer, or null when it must not be served: another cache version,
 * past its TTL (checked on read, not only by the sweep — an expired row that
 * has not been swept is still the nearest neighbour), a shape this build does
 * not read, or citations that do not line up with the sources. A hit that
 * would render as an empty or mis-numbered answer is worse than a miss.
 */
export function readStoredAnswer(
  answer: JsonObject,
  createdAt: Date,
  now: Date,
  ttlSeconds: number = ANSWER_CACHE_TTL_SECONDS,
): (CachedPayload & { question: string }) | null {
  const version = typeof answer.version === 'string' ? answer.version : '';
  if (
    !isUsableCacheEntry({
      version,
      storedAtMs: createdAt.getTime(),
      nowMs: now.getTime(),
      ttlSeconds,
    })
  ) {
    return null;
  }
  const parsed = storedAnswerSchema.safeParse(answer);
  if (!parsed.success) {
    return null;
  }
  const { claims, sources } = parsed.data;
  const aligned =
    sources.every((source, index) => source.index === index) &&
    claims.every((claim) => claim.sourceIndexes.every((index) => index < sources.length));
  if (!aligned || claims.length === 0 || sources.length === 0) {
    return null;
  }
  return { question: typeof answer.question === 'string' ? answer.question : '', claims, sources };
}
