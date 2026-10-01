import { type RawClaim, rawClaimSchema } from './answer.js';

export type ClaimScanEvent =
  /** The sentence of claim `index` as far as it has been written; carries no citation yet. */
  | { type: 'draft'; index: number; text: string }
  /** Claim `index` has closed; its citations are not checked yet. */
  | { type: 'claim'; index: number; claim: RawClaim }
  /** Claim `index` closed but did not have the claim shape. */
  | { type: 'malformed'; index: number };

type Frame =
  { kind: 'object'; expectKey: boolean; key: string | null } | { kind: 'array'; claims: boolean };

const ESCAPES: Readonly<Record<string, string>> = {
  '"': '"',
  '\\': '\\',
  '/': '/',
  b: '\b',
  f: '\f',
  n: '\n',
  r: '\r',
  t: '\t',
};

/**
 * Turns the streamed text of `{"claims":[{"text":..,"sources":[..]},..]}` into
 * finished claims and the draft of the claim being written, chunk by chunk.
 *
 * A small state machine over characters — container stack, string and escape
 * state, the current key — replacing the legacy regex scanner, which re-parsed
 * the whole buffer on every chunk and misread a `"text"` key inside a string.
 * All state survives between `push` calls, so a chunk may end anywhere: inside
 * a key, between a backslash and its escape, inside `é`, or between the
 * two halves of a surrogate pair. A claim is reported only once its closing
 * brace has arrived — a sentence shown and then rewritten is worse than a
 * slower answer — and a draft is never presented as finished.
 */
export class ClaimStreamScanner {
  private readonly stack: Frame[] = [];
  private inString = false;
  private stringIsKey = false;
  private stringIsText = false;
  private escaped = false;
  private unicode: string | null = null;
  private buffer = '';
  private claimRaw: string | null = null;
  private claimDepth = 0;
  private claimIndex = 0;
  private finished = false;
  private lastDraft = '';

  push(chunk: string): ClaimScanEvent[] {
    const events: ClaimScanEvent[] = [];
    for (const char of chunk) {
      if (this.finished) {
        break;
      }
      if (this.claimRaw !== null) {
        this.claimRaw += char;
      }
      if (this.inString) {
        this.readStringChar(char);
      } else {
        this.readStructureChar(char, events);
      }
    }
    if (this.inString && this.stringIsText) {
      const draft = withoutTrailingHighSurrogate(this.buffer);
      if (draft !== this.lastDraft) {
        this.lastDraft = draft;
        events.push({ type: 'draft', index: this.claimIndex, text: draft });
      }
    }
    return events;
  }

  /** Claims closed so far (kept or not). */
  get claimsSeen(): number {
    return this.claimIndex;
  }

  private readStructureChar(char: string, events: ClaimScanEvent[]): void {
    const top = this.stack[this.stack.length - 1];
    if (top === undefined && char !== '{') {
      return;
    }
    switch (char) {
      case '"':
        this.inString = true;
        this.buffer = '';
        this.stringIsKey = top?.kind === 'object' && top.expectKey;
        this.stringIsText =
          !this.stringIsKey &&
          this.claimRaw !== null &&
          this.stack.length === this.claimDepth &&
          top?.kind === 'object' &&
          top.key === 'text';
        return;
      case '{':
        if (top?.kind === 'array' && top.claims && this.claimRaw === null) {
          this.claimRaw = '{';
          this.claimDepth = this.stack.length + 1;
          this.lastDraft = '';
        }
        this.stack.push({ kind: 'object', expectKey: true, key: null });
        return;
      case '[':
        this.stack.push({
          kind: 'array',
          claims: top?.kind === 'object' && this.stack.length === 1 && top.key === 'claims',
        });
        return;
      case '}':
      case ']':
        this.stack.pop();
        if (char === '}' && this.claimRaw !== null && this.stack.length === this.claimDepth - 1) {
          events.push(this.finishClaim(this.claimRaw));
        }
        this.finished = this.stack.length === 0;
        return;
      case ':':
        if (top?.kind === 'object') {
          top.expectKey = false;
        }
        return;
      case ',':
        if (top?.kind === 'object') {
          top.expectKey = true;
          top.key = null;
        }
        return;
      default:
        return;
    }
  }

  private readStringChar(char: string): void {
    if (this.unicode !== null) {
      if (!/^[0-9a-fA-F]$/.test(char)) {
        // Not valid JSON; the final parse will reject the claim. Stop decoding.
        this.unicode = null;
        return;
      }
      this.unicode += char;
      if (this.unicode.length === 4) {
        this.buffer += String.fromCharCode(Number.parseInt(this.unicode, 16));
        this.unicode = null;
      }
      return;
    }
    if (this.escaped) {
      this.escaped = false;
      if (char === 'u') {
        this.unicode = '';
      } else {
        this.buffer += ESCAPES[char] ?? char;
      }
      return;
    }
    if (char === '\\') {
      this.escaped = true;
      return;
    }
    if (char === '"') {
      this.inString = false;
      const top = this.stack[this.stack.length - 1];
      if (this.stringIsKey && top?.kind === 'object') {
        top.key = this.buffer;
      }
      return;
    }
    this.buffer += char;
  }

  private finishClaim(raw: string): ClaimScanEvent {
    const index = this.claimIndex;
    this.claimIndex += 1;
    this.claimRaw = null;
    this.lastDraft = '';
    let parsed: ReturnType<typeof rawClaimSchema.safeParse>;
    try {
      parsed = rawClaimSchema.safeParse(JSON.parse(raw));
    } catch (error) {
      if (!(error instanceof SyntaxError)) {
        throw error;
      }
      return { type: 'malformed', index };
    }
    return parsed.success
      ? { type: 'claim', index, claim: parsed.data }
      : { type: 'malformed', index };
  }
}

/** A high surrogate waits for its pair; showing it alone renders as a broken glyph. */
function withoutTrailingHighSurrogate(text: string): string {
  const last = text.charCodeAt(text.length - 1);
  return last >= 0xd800 && last <= 0xdbff ? text.slice(0, -1) : text;
}
