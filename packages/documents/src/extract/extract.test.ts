import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { buildDocx, wordParagraph } from '../__fixtures__/office.js';
import { extractDocument } from './extract.js';

const PDF = readFileSync(new URL('./__fixtures__/qualification.pdf', import.meta.url));

describe('extractDocument', () => {
  it('decides the format by magic bytes, not by the header', async () => {
    // Borrowers mislabel content types constantly; the bytes do not lie.
    const outcome = await extractDocument(PDF, { contentType: 'application/octet-stream' });
    expect(outcome).toMatchObject({ kind: 'ok', extraction: { format: 'pdf', pageCount: 3 } });
  }, 60_000);

  it('reads a DOCX served without a useful type', async () => {
    const outcome = await extractDocument(
      buildDocx(wordParagraph('Minimum average annual turnover')),
      { contentType: '' },
    );
    expect(outcome).toMatchObject({ kind: 'ok', extraction: { format: 'docx' } });
  }, 60_000);

  it('flattens HTML', async () => {
    const outcome = await extractDocument(
      Buffer.from('<html><body><p>Terms of Reference</p></body></html>'),
      {
        contentType: 'text/html',
      },
    );
    expect(outcome).toMatchObject({
      kind: 'ok',
      extraction: { format: 'html', text: 'Terms of Reference' },
    });
  });

  it('reads plain text only when the type says so, in the declared charset', async () => {
    const bytes = Buffer.from([0xd2, 0xe5, 0xed, 0xe4, 0xe5, 0xf0]);
    const outcome = await extractDocument(bytes, {
      contentType: 'text/plain; charset=windows-1251',
    });
    expect(outcome).toMatchObject({
      kind: 'ok',
      extraction: { format: 'text', text: 'Тендер', hasTextLayer: true },
    });
  });

  it('says an unrecognised format is unrecognised rather than guessing', async () => {
    const outcome = await extractDocument(Buffer.from('\u0000\u0001\u0002binary'), {
      contentType: 'application/x-thing',
    });
    expect(outcome.kind).toBe('unsupported');
    expect(outcome.kind === 'unsupported' ? outcome.reason : '').toContain('unrecognised');
  });

  it('refuses to sniff a NUL-laden payload as text, whatever the header says', async () => {
    const outcome = await extractDocument(Buffer.from(`abc\u0000def`), {
      contentType: 'text/plain',
    });
    expect(outcome.kind).toBe('unsupported');
  });

  it('strips NUL bytes and applies the text cap', async () => {
    const bytes = Buffer.from(`abc\u0000def${'x'.repeat(50)}`);
    const outcome = await extractDocument(bytes, { format: 'text', maxChars: 10 });
    expect(outcome).toMatchObject({
      kind: 'ok',
      extraction: { text: 'abcdefxxxx', truncated: true },
    });
  });

  it('trusts a format the caller already sniffed', async () => {
    const outcome = await extractDocument(Buffer.from('plain words'), { format: 'text' });
    expect(outcome).toMatchObject({
      kind: 'ok',
      extraction: { format: 'text', text: 'plain words' },
    });
  });
});
