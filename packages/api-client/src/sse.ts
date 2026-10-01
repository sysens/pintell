/** One dispatched server-sent event. */
export interface SseFrame {
  /** The `event:` field, `message` when the frame named none. */
  event: string;
  /** `data:` lines joined with `\n`. */
  data: string;
  /** Last event id seen on the stream (it persists across frames, per the spec). */
  id: string | null;
  /** Last reconnection delay the server asked for, in milliseconds. */
  retry: number | null;
}

const LF = 0x0a;
const CR = 0x0d;
const BOM = '﻿';

/**
 * Incremental parser for the `text/event-stream` format (WHATWG HTML §9.2.6).
 * Accepts text in arbitrary chunks: lines may end in CRLF, LF or CR — even
 * with the CR and LF in different chunks — and a frame may span any number
 * of chunks. Comment lines (`:keep-alive`) and unknown fields are ignored; a
 * frame without data lines is not dispatched.
 */
export class SseDecoder {
  #buffer = '';
  #started = false;
  /** The previous chunk ended in CR, so an LF opening this one belongs to that line break. */
  #pendingCr = false;
  #eventType = '';
  #dataLines: string[] = [];
  #lastEventId: string | null = null;
  #retry: number | null = null;

  /** Feeds decoded text; returns the frames completed by it, in order. */
  push(chunk: string): SseFrame[] {
    let text = chunk;
    if (!this.#started && text !== '') {
      this.#started = true;
      if (text.startsWith(BOM)) {
        text = text.slice(BOM.length);
      }
    }
    if (this.#pendingCr && text !== '') {
      this.#pendingCr = false;
      if (text.charCodeAt(0) === LF) {
        text = text.slice(1);
      }
    }
    const buffer = this.#buffer + text;
    const frames: SseFrame[] = [];
    let lineStart = 0;
    for (let index = 0; index < buffer.length; index += 1) {
      const code = buffer.charCodeAt(index);
      if (code !== LF && code !== CR) {
        continue;
      }
      const frame = this.#processLine(buffer.slice(lineStart, index));
      if (frame !== null) {
        frames.push(frame);
      }
      if (code === CR) {
        if (index + 1 === buffer.length) {
          this.#pendingCr = true;
        } else if (buffer.charCodeAt(index + 1) === LF) {
          index += 1;
        }
      }
      lineStart = index + 1;
    }
    this.#buffer = buffer.slice(lineStart);
    return frames;
  }

  #processLine(line: string): SseFrame | null {
    if (line === '') {
      return this.#dispatch();
    }
    if (line.startsWith(':')) {
      return null;
    }
    const colon = line.indexOf(':');
    const field = colon === -1 ? line : line.slice(0, colon);
    let value = colon === -1 ? '' : line.slice(colon + 1);
    if (value.startsWith(' ')) {
      value = value.slice(1);
    }
    switch (field) {
      case 'event':
        this.#eventType = value;
        break;
      case 'data':
        this.#dataLines.push(value);
        break;
      case 'id':
        if (!value.includes('\0')) {
          this.#lastEventId = value;
        }
        break;
      case 'retry':
        if (/^\d+$/.test(value)) {
          this.#retry = Number(value);
        }
        break;
      default:
        break;
    }
    return null;
  }

  #dispatch(): SseFrame | null {
    const frame =
      this.#dataLines.length === 0
        ? null
        : {
            event: this.#eventType === '' ? 'message' : this.#eventType,
            data: this.#dataLines.join('\n'),
            id: this.#lastEventId,
            retry: this.#retry,
          };
    this.#eventType = '';
    this.#dataLines = [];
    return frame;
  }
}

/**
 * Reads a byte stream as server-sent events. UTF-8 sequences split across
 * network chunks are reassembled; a frame left incomplete when the stream
 * ends is discarded, as the spec requires. Stopping iteration early (`break`,
 * `return`) cancels the stream, which closes the underlying connection.
 */
export async function* parseSseStream(
  stream: ReadableStream<Uint8Array>,
): AsyncGenerator<SseFrame, void, undefined> {
  const reader = stream.getReader();
  const decoder = new TextDecoder('utf-8');
  const parser = new SseDecoder();
  let drained = false;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) {
        drained = true;
        yield* parser.push(decoder.decode());
        return;
      }
      yield* parser.push(decoder.decode(value, { stream: true }));
    }
  } finally {
    try {
      if (!drained) {
        await reader.cancel();
      }
    } finally {
      reader.releaseLock();
    }
  }
}
