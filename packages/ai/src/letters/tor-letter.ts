import type { Locale } from '@pintell/contracts';

import { callClaude, type CallMeta } from '../core/claude-call.js';
import type { ClaudeClient, ClaudeRequest } from '../core/claude-client.js';
import type { AiFailure } from '../core/failure.js';
import { DEFAULT_CLAUDE_MODEL, type ModelSettings } from '../core/models.js';
import { buildClaudeRequest, userText } from '../core/request.js';
import {
  DOCUMENT_NAMES,
  LETTER_LANGUAGES,
  PLACEHOLDER_FIELDS,
  type PlaceholderField,
  PLACEHOLDERS,
  type RequestedDocuments,
  TOR_LETTER_PROMPT_VERSION,
  TOR_LETTER_SYSTEM_PROMPT,
} from './tor-letter-prompt.js';

/** Letters are short prose; `low` effort keeps the first token quick for a streamed draft. */
export const TOR_LETTER_DEFAULTS: ModelSettings = {
  model: DEFAULT_CLAUDE_MODEL,
  effort: 'low',
  maxTokens: 4_000,
  refusalFallback: true,
};

/** What the notice says. Unknown facts are null and become placeholders, never guesses. */
export interface TorLetterNotice {
  title: string;
  reference: string | null;
  projectName?: string | null;
  procuringEntity?: string | null;
  contactName?: string | null;
  contactEmail?: string | null;
  contactAddress?: string | null;
  /** Display form of the submission deadline, formatted by the caller. */
  deadline?: string | null;
  country?: string | null;
}

/** What the requesting company told us about itself. */
export interface TorLetterSender {
  companyName?: string | null;
  contactPerson?: string | null;
  position?: string | null;
  email?: string | null;
  phone?: string | null;
  address?: string | null;
}

export interface TorLetterInput {
  locale: Locale;
  notice: TorLetterNotice;
  sender?: TorLetterSender;
  documents?: RequestedDocuments;
  /** Display form of the letter date; a placeholder when omitted. */
  date?: string | null;
  /**
   * The sender's own addition (a clarification question, bidding as a consortium
   * lead). Written in the sender's voice; never a source of facts about the tender.
   */
  senderNotes?: string | null;
}

export interface TorLetter {
  text: string;
  /** Placeholders left for the vendor to fill, in order of first appearance. */
  placeholders: string[];
}

export type TorLetterResult =
  | { ok: true; value: TorLetter; meta: CallMeta }
  | ({ ok: false; meta: CallMeta | null } & AiFailure);

/** Upstream text is untrusted: strip control characters and bound the length. */
function clean(value: string | null | undefined, limit = 300): string | null {
  const text =
    value
      ?.replace(/\p{Cc}+/gu, ' ')
      .replace(/\s+/gu, ' ')
      .trim() ?? '';
  return text === '' ? null : text.slice(0, limit);
}

/** The facts as the model sees them: every value either given or a placeholder. */
export function letterFacts(input: TorLetterInput): Record<string, string> {
  const placeholder = (field: PlaceholderField) => PLACEHOLDERS[input.locale][field];
  const or = (value: string | null | undefined, field: PlaceholderField) =>
    clean(value) ?? placeholder(field);
  const facts: Record<string, string> = {
    letterDate: or(input.date, 'date'),
    senderCompany: or(input.sender?.companyName, 'senderCompany'),
    senderName: or(input.sender?.contactPerson, 'senderName'),
    senderPosition: or(input.sender?.position, 'senderPosition'),
    senderEmail: or(input.sender?.email, 'senderEmail'),
    senderPhone: or(input.sender?.phone, 'senderPhone'),
    senderAddress: or(input.sender?.address, 'senderAddress'),
    recipientName: or(input.notice.contactName, 'recipientName'),
    procuringEntity: or(input.notice.procuringEntity, 'procuringEntity'),
    recipientAddress: or(input.notice.contactAddress, 'recipientAddress'),
    procurementTitle: clean(input.notice.title, 500) ?? placeholder('title'),
    procurementReference: or(input.notice.reference, 'reference'),
    documentsRequested: DOCUMENT_NAMES[input.locale][input.documents ?? 'tor'],
  };
  const optional: [string, string | null | undefined][] = [
    ['recipientEmail', input.notice.contactEmail],
    ['projectName', input.notice.projectName],
    ['submissionDeadline', input.notice.deadline],
    ['country', input.notice.country],
  ];
  for (const [name, value] of optional) {
    const text = clean(value);
    if (text !== null) {
      facts[name] = text;
    }
  }
  const notes = clean(input.senderNotes, 1_000);
  if (notes !== null) {
    facts.senderNotes = notes;
  }
  return facts;
}

export function buildTorLetterRequest(
  input: TorLetterInput,
  settings: Partial<ModelSettings> = {},
): ClaudeRequest {
  const facts = JSON.stringify(letterFacts(input), null, 2);
  const content = `Write the letter in ${LETTER_LANGUAGES[input.locale]}.\n\n<facts>\n${facts.replace(/<\/?facts\s*>/giu, '')}\n</facts>`;
  return buildClaudeRequest({
    settings: { ...TOR_LETTER_DEFAULTS, ...settings },
    system: TOR_LETTER_SYSTEM_PROMPT,
    messages: [userText(content)],
  });
}

/** Placeholders of this locale that remain in the letter, in order of appearance. */
export function placeholdersIn(text: string, locale: Locale): string[] {
  const known = PLACEHOLDER_FIELDS.map((field) => PLACEHOLDERS[locale][field]);
  return known
    .map((token) => ({ token, at: text.indexOf(token) }))
    .filter((entry) => entry.at >= 0)
    .sort((a, b) => a.at - b.at)
    .map((entry) => entry.token);
}

/**
 * Streams a ToR request letter (pitch: "ToR Missing — AI drafts official
 * procurement request letters"). The draft is plain text for the vendor to
 * review and send themselves; nothing here sends anything.
 */
export async function streamTorRequestLetter(
  client: ClaudeClient,
  input: TorLetterInput,
  options: {
    settings?: Partial<ModelSettings>;
    onText?: (delta: string) => void;
    signal?: AbortSignal;
    now?: () => number;
  } = {},
): Promise<TorLetterResult> {
  const call = await callClaude(client, buildTorLetterRequest(input, options.settings), {
    promptVersion: TOR_LETTER_PROMPT_VERSION,
    feature: 'tor_letter',
    ...(options.onText === undefined ? {} : { onText: options.onText }),
    ...(options.signal === undefined ? {} : { signal: options.signal }),
    ...(options.now === undefined ? {} : { now: options.now }),
  });
  if (!call.ok) {
    return call;
  }
  const text = call.text.trim();
  return {
    ok: true,
    value: { text, placeholders: placeholdersIn(text, input.locale) },
    meta: call.meta,
  };
}
