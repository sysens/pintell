import type { ClaudeClient, ClaudeMessage, ClaudeRequest } from '@pintell/ai';

/** Scripted Claude doubles for the extraction tests. No network, no key. */

type Row = Record<string, string | number | boolean | null | object>;

/** Two clauses of a real Invitation for Bids: L1 reads a turnover and a bid security. */
export const NOTICE_BODY =
  '<p>Minimum average annual turnover of USD 28,000,000.00 (twenty-eight ' +
  'million United States Dollars), calculated as total certified payments ' +
  'received for contracts in progress and/or completed within past three ' +
  'years (2023-2025), divided by three.</p>' +
  '<p>All Bids must be accompanied by a Bid Security of USD 280,000.00 (Two ' +
  'hundred and eighty thousand United States Dollars).</p>' +
  '<p>The consultant shall have at least 3 years of general experience.</p>';

export const EXPERIENCE_QUOTE = 'The consultant shall have at least 3 years of general experience.';

export const SUMMARY = {
  en: 'Supervision of rural road works in two regions.',
  uz: "Ikki viloyatda qishloq yo'llari ishlarini nazorat qilish.",
  ru: 'Надзор за дорожными работами в двух регионах.',
};

export function requirementRow(key: string, quote: string, overrides: Row = {}): Row {
  return {
    evidenceQuote: quote,
    key,
    label: 'Years of general experience',
    labelUz: 'Umumiy tajriba yillari',
    labelRu: 'Годы общего опыта',
    expression: {
      kind: 'scalar',
      key: 'general_experience_years',
      op: '>=',
      value: 3,
      unit: 'years',
    },
    appliesTo: 'single',
    isMandatory: true,
    importance: 'medium',
    confidence: 0.9,
    ...overrides,
  };
}

export interface AnswerParts {
  readonly requirements?: Row[];
  readonly expertPositions?: Row[];
  readonly evaluationCriteria?: Row[];
  readonly requiredDocuments?: Row[];
  readonly scopeSummary?: { en: string; uz: string; ru: string } | null;
  readonly tenderRules?: Row | null;
  readonly extractionConfidence?: number;
}

/** A complete model response carrying an extraction answer. */
export function answer(parts: AnswerParts = {}, model = 'claude-opus-5'): ClaudeMessage {
  const payload = {
    requirements: parts.requirements ?? [],
    expertPositions: parts.expertPositions ?? [],
    evaluationCriteria: parts.evaluationCriteria ?? [],
    requiredDocuments: parts.requiredDocuments ?? [],
    ...(parts.scopeSummary === undefined ? {} : { scopeSummary: parts.scopeSummary }),
    tenderRules: parts.tenderRules ?? null,
    extractionConfidence: parts.extractionConfidence ?? 0.9,
  };
  return {
    content: [{ type: 'text', text: JSON.stringify(payload), citations: null }],
    model,
    stop_reason: 'end_turn',
    stop_details: null,
    usage: {
      cache_creation: null,
      cache_creation_input_tokens: 50,
      cache_read_input_tokens: 400,
      fallback_credit: null,
      inference_geo: null,
      input_tokens: 1000,
      iterations: null,
      output_tokens: 200,
      output_tokens_details: null,
      server_tool_use: null,
      service_tier: 'standard',
      speed: null,
    },
  };
}

/**
 * A reply that carries no answer: the model was paid for and said nothing, so
 * the extractor reports it as data (`empty_response`) with the call's spend.
 * A plain `Error` thrown by the client is a programmer error and propagates.
 */
export function emptyReply(): ClaudeMessage {
  return { ...answer(), content: [] };
}

/** What the model says of a source: one reply, or one per request by the lists it asks for. */
type Reply = ClaudeMessage | Error | ((asked: readonly string[]) => ClaudeMessage | Error);

/** The lists a request asks for: what tells one part of an answer from another. */
export function askedOf(request: ClaudeRequest | undefined): string[] {
  return Object.keys(request?.output_config?.format?.schema.properties ?? {});
}

/** The text a request shows the model as its source; null for a request that reads none. */
function sourceOf(request: ClaudeRequest): string | null {
  return /<source>\n([\s\S]*)\n<\/source>/u.exec(userText(request))?.[1] ?? null;
}

/**
 * Replies from a script, in order; an `Error` entry is thrown by `send`.
 *
 * One entry is what the model says of one source. On Anthropic's API a source
 * is read for everything by three requests, each asking a part of the answer
 * (`RequirementExtractor.requests`), and each of them is given the entry of
 * its source and reads its own lists out of it. So a script says what the
 * model reads, not how many requests that takes: `requests` holds every
 * request, `readings` counts the entries served. A source read a second time
 * takes the next entry, and a request that shows no source takes one of its
 * own. An entry that is a function answers each request of its source by the
 * lists that request asks for: the way to fail one part and not the others.
 */
export class ScriptedClaude implements ClaudeClient {
  readonly requests: ClaudeRequest[] = [];
  readings = 0;
  readonly #replies: Reply[];
  readonly #open = new Map<string, { reply: Reply; asked: Set<string> }>();

  constructor(...replies: Reply[]) {
    this.#replies = replies;
  }

  send(request: ClaudeRequest): Promise<ClaudeMessage> {
    this.requests.push(request);
    const source = sourceOf(request);
    const asked = askedOf(request).join(',');
    let reading = source === null ? undefined : this.#open.get(source);
    if (reading === undefined || reading.asked.has(asked)) {
      const reply = this.#replies.shift();
      if (reply === undefined) {
        return Promise.reject(
          new Error('the script has no reply left: the model was called too often'),
        );
      }
      reading = { reply, asked: new Set() };
      this.readings += 1;
      if (source !== null) {
        this.#open.set(source, reading);
      }
    }
    reading.asked.add(asked);
    const reply =
      typeof reading.reply === 'function' ? reading.reply(askedOf(request)) : reading.reply;
    return reply instanceof Error ? Promise.reject(reply) : Promise.resolve(reply);
  }
}

/** The requests one full reading of a source takes on Anthropic's API: its three parts. */
export const PARTS = 3;

/** The user-turn text of a request, to assert what the model was shown. */
export function userText(request: ClaudeRequest | undefined): string {
  const content = request?.messages.at(-1)?.content;
  if (typeof content === 'string') {
    return content;
  }
  return (content ?? []).map((block) => (block.type === 'text' ? block.text : '')).join('');
}
