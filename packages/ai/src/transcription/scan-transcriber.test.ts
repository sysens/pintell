import { APIConnectionError, InternalServerError } from '@anthropic-ai/sdk';
import { describe, expect, it } from 'vitest';

import { message, refusal, ScriptedClaude } from '../__fixtures__/claude.js';
import { UnsupportedGatewayRequestError } from '../core/gateway/gateway-request.js';
import { type PageBatch, ScanTranscriber, transcriptionMaxTokens } from './scan-transcriber.js';
import { pageMarker, TRANSCRIPTION_SYSTEM_PROMPT } from './transcription-prompt.js';

const PDF = new Uint8Array([37, 80, 68, 70, 45, 49, 46, 52]);

function batch(firstPage: number, pageCount: number): PageBatch {
  return { firstPage, pageCount, pdf: PDF };
}

function pages(...texts: string[]): string {
  return texts.map((text, index) => `${pageMarker(index + 1)}\n${text}`).join('\n');
}

function transcriber(claude: ScriptedClaude): ScanTranscriber {
  return new ScanTranscriber(claude, {}, { concurrency: 1, now: () => 0 });
}

describe('ScanTranscriber', () => {
  it('sends the pages as a PDF document block ahead of the instruction', () => {
    const request = transcriber(new ScriptedClaude([])).buildRequest(batch(11, 3));
    expect(request.max_tokens).toBe(transcriptionMaxTokens(3));
    expect(request.system).toEqual([
      { type: 'text', text: TRANSCRIPTION_SYSTEM_PROMPT, cache_control: { type: 'ephemeral' } },
    ]);
    expect(request.messages).toEqual([
      {
        role: 'user',
        content: [
          {
            type: 'document',
            source: {
              type: 'base64',
              media_type: 'application/pdf',
              data: Buffer.from(PDF).toString('base64'),
            },
          },
          { type: 'text', text: expect.stringContaining('exactly 3 pages') as string },
        ],
      },
    ]);
    // Plain text, page by page: a JSON schema would spend tokens escaping every line.
    expect(request.output_config?.format).toBeUndefined();
  });

  it('numbers the pages of every batch as the document numbers them', async () => {
    const claude = new ScriptedClaude([
      message(pages('one', 'two')),
      message(pages('three [illegible]')),
    ]);
    const result = await transcriber(claude).transcribe([batch(1, 2), batch(3, 1)]);
    expect(result.pages).toEqual([
      { page: 1, text: 'one', illegibleMarks: 0 },
      { page: 2, text: 'two', illegibleMarks: 0 },
      { page: 3, text: 'three [illegible]', illegibleMarks: 1 },
    ]);
    expect(result).toMatchObject({ missingPages: [], failure: null });
    expect(result.calls).toHaveLength(2);
  });

  it('leaves out the page numbers a page prints, by its number in the document', async () => {
    const claude = new ScriptedClaude([message(pages('за последние 10\n\n6', 'лет; опыт\n\n7'))]);
    const result = await transcriber(claude).transcribe([batch(6, 2)]);
    expect(result.pages.map((page) => [page.page, page.text])).toEqual([
      [6, 'за последние 10'],
      [7, 'лет; опыт'],
    ]);
  });

  it('reports the pages an answer leaves out and keeps the ones it gave', async () => {
    const claude = new ScriptedClaude([message(pages('one'))]);
    const result = await transcriber(claude).transcribe([batch(5, 2)]);
    expect(result.pages.map((page) => page.page)).toEqual([5]);
    expect(result.missingPages).toEqual([6]);
    expect(result.failure).toEqual({
      reason: 'invalid_output',
      message: 'The answer holds 1 of 2 pages.',
    });
  });

  it('keeps the finished pages of an answer cut off at max_tokens', async () => {
    const cut = message(pages('one', 'two', 'half of thr'), { stopReason: 'max_tokens' });
    const result = await transcriber(new ScriptedClaude([cut])).transcribe([batch(1, 3)]);
    expect(result.pages.map((page) => page.text)).toEqual(['one', 'two']);
    expect(result.missingPages).toEqual([3]);
    expect(result.failure?.reason).toBe('max_tokens');
  });

  it('counts a refused batch as missing pages, billed as it was', async () => {
    const claude = new ScriptedClaude([refusal(), message(pages('eleven'))]);
    const result = await transcriber(claude).transcribe([batch(1, 10), batch(11, 1)]);
    expect(result.pages.map((page) => page.page)).toEqual([11]);
    expect(result.missingPages).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(result.failure?.reason).toBe('refused');
    expect(result.calls).toHaveLength(2);
    // An answered request is never asked again.
    expect(claude.calls).toBe(2);
  });

  it('asks once more for a batch that was never answered', async () => {
    const overloaded = new InternalServerError(529, undefined, 'overloaded', new Headers());
    const claude = new ScriptedClaude([overloaded, message(pages('two')), message(pages('one'))]);
    const result = await transcriber(claude).transcribe([batch(1, 1), batch(2, 1)]);
    expect(result.pages.map((page) => page.text)).toEqual(['one', 'two']);
    expect(result).toMatchObject({ missingPages: [], failure: null });
    expect(claude.calls).toBe(3);
  });

  it('gives up on a batch that fails twice without an answer', async () => {
    const reset = new APIConnectionError({ message: 'reset' });
    const result = await transcriber(new ScriptedClaude([reset, reset])).transcribe([batch(1, 2)]);
    expect(result).toMatchObject({ pages: [], missingPages: [1, 2], calls: [] });
    expect(result.failure?.reason).toBe('connection');
  });

  it('reports a gateway, which cannot carry a PDF, instead of throwing', async () => {
    const gateway = new UnsupportedGatewayRequestError('a document content block');
    const claude = new ScriptedClaude([gateway]);
    const result = await transcriber(claude).transcribe([batch(1, 1)]);
    expect(result.failure?.reason).toBe('not_configured');
    // Not a failure a second request would fix.
    expect(claude.calls).toBe(1);
  });

  it('lets a programmer error surface', async () => {
    const claude = new ScriptedClaude([new TypeError('undefined is not a function')]);
    await expect(transcriber(claude).transcribe([batch(1, 1)])).rejects.toBeInstanceOf(TypeError);
  });
});
