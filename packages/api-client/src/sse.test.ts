import { describe, expect, it } from 'vitest';

import { chunkedStream } from './__fixtures__/http.js';
import { parseSseStream, SseDecoder, type SseFrame } from './sse.js';

function decodeAll(chunks: readonly string[]): SseFrame[] {
  const decoder = new SseDecoder();
  return chunks.flatMap((chunk) => decoder.push(chunk));
}

async function collect(stream: ReadableStream<Uint8Array>): Promise<SseFrame[]> {
  const frames: SseFrame[] = [];
  for await (const frame of parseSseStream(stream)) {
    frames.push(frame);
  }
  return frames;
}

describe('SseDecoder', () => {
  it('parses named events and defaults the name to message', () => {
    const frames = decodeAll(['event: stage\ndata: {"stage":"reading"}\n\ndata: plain\n\n']);
    expect(frames).toEqual([
      { event: 'stage', data: '{"stage":"reading"}', id: null, retry: null },
      { event: 'message', data: 'plain', id: null, retry: null },
    ]);
  });

  it('reassembles a frame split at every possible chunk boundary', () => {
    const wire = 'event: draft\ndata: {"index":0,"text":"Hel"}\n\n';
    for (let cut = 1; cut < wire.length; cut += 1) {
      const frames = decodeAll([wire.slice(0, cut), wire.slice(cut)]);
      expect(frames).toEqual([
        { event: 'draft', data: '{"index":0,"text":"Hel"}', id: null, retry: null },
      ]);
    }
  });

  it('accepts CRLF, LF and bare CR line endings, including CRLF split across chunks', () => {
    expect(decodeAll(['data: a\r\n\r\n'])).toHaveLength(1);
    expect(decodeAll(['data: b\r\r'])).toHaveLength(1);
    const split = decodeAll(['data: c\r', '\n\r', '\ndata: d\r\n\r\n']);
    expect(split.map((frame) => frame.data)).toEqual(['c', 'd']);
  });

  it('joins multi-line data with LF and keeps an empty data line', () => {
    const frames = decodeAll(['data: first\ndata:second\ndata\n\n']);
    expect(frames[0]?.data).toBe('first\nsecond\n');
  });

  it('ignores comments and keep-alives, and never dispatches a frame without data', () => {
    const frames = decodeAll([': keep-alive\n\n', ':\n', 'event: stage\n\n', 'data: x\n\n']);
    expect(frames).toEqual([{ event: 'message', data: 'x', id: null, retry: null }]);
  });

  it('keeps the last event id across frames and reads retry', () => {
    const frames = decodeAll([
      'id: 7\nretry: 3000\ndata: a\n\n',
      'data: b\n\n',
      'retry: soon\ndata: c\n\n',
    ]);
    expect(frames.map((frame) => [frame.id, frame.retry])).toEqual([
      ['7', 3000],
      ['7', 3000],
      ['7', 3000],
    ]);
  });

  it('strips one leading space only, and a leading byte-order mark', () => {
    const frames = decodeAll(['﻿data:  two spaces\n\n']);
    expect(frames[0]?.data).toBe(' two spaces');
  });
});

describe('parseSseStream', () => {
  it('decodes UTF-8 sequences split across network chunks', async () => {
    const bytes = new TextEncoder().encode('data: {"text":"Qo‘shimcha ma’lumot — ✓"}\n\n');
    const chunks = Array.from(bytes, (byte) => Uint8Array.of(byte));
    const frames = await collect(chunkedStream(chunks).stream);
    expect(frames[0]?.data).toBe('{"text":"Qo‘shimcha ma’lumot — ✓"}');
  });

  it('discards a frame left incomplete when the stream ends', async () => {
    const frames = await collect(chunkedStream(['data: done\n\n', 'data: cut off']).stream);
    expect(frames.map((frame) => frame.data)).toEqual(['done']);
  });

  it('cancels the stream when the consumer stops early', async () => {
    const source = chunkedStream(['data: 1\n\n', 'data: 2\n\n', 'data: 3\n\n']);
    for await (const frame of parseSseStream(source.stream)) {
      expect(frame.data).toBe('1');
      break;
    }
    expect(source.cancelled()).toBe(true);
  });
});
