import { describe, expect, it } from 'vitest';

import { buildDocx, wordParagraph, wordTable } from '../__fixtures__/office.js';
import { renderBlocks } from './blocks.js';
import { blocksFromDocx, blocksFromHtml } from './html-blocks.js';
import { blocksFromMarkdown } from './markdown-blocks.js';
import { chunkStructured, embedTextOf, groupBlocks } from './structural-chunker.js';

const TOR = `# Terms of Reference

Consulting services for road supervision.

## 3. Qualification Requirements

### 3.2 Financial Capacity

The average annual turnover shall be at least USD 22.4 million.

| Criterion | Requirement | Documentation |
| --- | --- | --- |
| Turnover | USD 22.4m | Audited accounts |
| Experience | 3 contracts | Completion certificates |

### 3.3 Personnel

A team leader with 10 years of experience is required.
`;

describe('blocksFromMarkdown', () => {
  it('gives a passage the headings above it', () => {
    const turnover = blocksFromMarkdown(TOR).find((entry) => entry.text.includes('22.4 million'));
    expect(turnover?.headingPath).toEqual([
      'Terms of Reference',
      '3. Qualification Requirements',
      '3.2 Financial Capacity',
    ]);
  });

  it('keeps a table as one block with its header row', () => {
    const table = blocksFromMarkdown(TOR).find((entry) => entry.kind === 'table');
    expect(table?.text).toContain('| Criterion | Requirement | Documentation |');
    expect(table?.text).toContain('Audited accounts');
    expect(table?.text).toContain('Completion certificates');
  });

  it('keeps a fenced block whole, blank lines included', () => {
    const code = blocksFromMarkdown('# Data\n\n```\nrow one\n\nrow two\n```\n').find(
      (entry) => entry.kind === 'code',
    );
    expect(code?.text).toContain('row one');
    expect(code?.text).toContain('row two');
  });

  it('reads Setext headings too', () => {
    const body = blocksFromMarkdown('Qualification\n=============\n\nTurnover of USD 5m.\n').find(
      (entry) => entry.text.includes('USD 5m'),
    );
    expect(body?.headingPath).toEqual(['Qualification']);
  });

  it('renders every block into the text the chunks are measured against', () => {
    const blocks = blocksFromMarkdown(TOR);
    const rendered = renderBlocks(blocks);
    for (const entry of blocks) {
      expect(rendered).toContain(entry.text);
    }
  });
});

describe('groupBlocks and embedTextOf', () => {
  it('starts a new chunk at a heading however much room is left', () => {
    const chunks = groupBlocks(blocksFromMarkdown(TOR), 4000).map(embedTextOf);
    expect(chunks.some((chunk) => chunk.includes('3.3 Personnel'))).toBe(true);
    const personnel = chunks.find((chunk) => chunk.includes('team leader'));
    expect(personnel).not.toContain('22.4 million');
  });

  it('never packs a table with its neighbours', () => {
    const batches = groupBlocks(blocksFromMarkdown(TOR), 100_000);
    const withTable = batches.filter((batch) => batch.some((entry) => entry.kind === 'table'));
    expect(withTable).toHaveLength(1);
    expect(withTable[0]).toHaveLength(1);
  });

  it('prints the breadcrumb once, before the passage', () => {
    const batch = blocksFromMarkdown(TOR).filter((entry) => entry.text.includes('22.4 million'));
    const text = embedTextOf(batch);
    expect(text.split('3.2 Financial Capacity')).toHaveLength(2);
    expect(text.startsWith('Terms of Reference › ')).toBe(true);
  });
});

describe('chunkStructured', () => {
  it('bakes the breadcrumb into embedded text but points offsets at the body', () => {
    const { text, chunks } = chunkStructured(blocksFromMarkdown(TOR), { minChunkChars: 1 });
    const turnover = chunks.find((chunk) => chunk.text.includes('22.4 million'));

    expect(
      turnover?.embedText.startsWith(
        'Terms of Reference › 3. Qualification Requirements › 3.2 Financial Capacity',
      ),
    ).toBe(true);
    expect(turnover?.headingPath).toEqual([
      'Terms of Reference',
      '3. Qualification Requirements',
      '3.2 Financial Capacity',
    ]);
    for (const chunk of chunks) {
      expect(text.slice(chunk.charStart ?? -1, chunk.charEnd ?? -1)).toBe(chunk.text);
    }
  });

  it('keeps offsets exact through a normaliser applied to text and bodies alike', () => {
    const collapse = (value: string): string => value.replace(/\s+/g, ' ').trim();
    const { text, chunks } = chunkStructured(blocksFromMarkdown(TOR), {
      minChunkChars: 1,
      normalise: collapse,
    });
    expect(text).not.toContain('\n');
    for (const chunk of chunks) {
      expect(chunk.charStart).not.toBeNull();
      expect(text.slice(chunk.charStart ?? -1, chunk.charEnd ?? -1)).toBe(chunk.text);
    }
  });

  it('leaves offsets null rather than guessing when a body cannot be found', () => {
    let calls = 0;
    const lossy = (value: string): string => {
      calls += 1;
      return calls === 1 ? value : `${value}!`;
    };
    const { chunks } = chunkStructured(blocksFromMarkdown(TOR), {
      minChunkChars: 1,
      normalise: lossy,
    });
    expect(chunks.every((chunk) => chunk.charStart === null && chunk.charEnd === null)).toBe(true);
  });

  it('skips chunks below the minimum and numbers the rest densely', () => {
    const { chunks } = chunkStructured(blocksFromMarkdown(TOR), { minChunkChars: 100 });
    expect(chunks.map((chunk) => chunk.ordinal)).toEqual(chunks.map((_, index) => index));
    expect(chunks.every((chunk) => chunk.embedText.length >= 100)).toBe(true);
  });
});

describe('blocksFromHtml', () => {
  it('keeps a table as a grid and does not print padding levels', () => {
    const blocks = blocksFromHtml(
      '<h2>Criteria</h2><p>See below.</p>' +
        '<table><tr><th>Criterion</th><th>Requirement</th></tr><tr><td>Turnover</td><td>USD 22.4m</td></tr></table>',
    );
    const table = blocks.find((entry) => entry.kind === 'table');
    expect(table?.text).toBe(
      '| Criterion | Requirement |\n| --- | --- |\n| Turnover | USD 22.4m |',
    );
    // The document opens at <h2>, so level 1 is padded — and not printed.
    expect(table?.headingPath).toEqual(['', 'Criteria']);
    expect(embedTextOf(table === undefined ? [] : [table]).startsWith('Criteria\n')).toBe(true);
  });

  it('yields what it can from malformed markup', () => {
    expect(
      blocksFromHtml('<h1>Open<p>Unclosed paragraph').some((entry) =>
        entry.text.includes('Unclosed paragraph'),
      ),
    ).toBe(true);
  });

  it('folds a nested table into its cell instead of losing the outer rows', () => {
    const blocks = blocksFromHtml(
      '<table><tr><td>Outer</td><td><table><tr><td>inner</td></tr></table></td></tr><tr><td>Second</td><td>row</td></tr></table>',
    );
    expect(blocks.find((entry) => entry.kind === 'table')?.text).toBe(
      '| Outer | inner |\n| --- | --- |\n| Second | row |',
    );
  });

  it('ignores scripts and styles', () => {
    expect(
      blocksFromHtml('<script>x()</script><style>p{}</style><p>Body</p>').map(
        (entry) => entry.text,
      ),
    ).toEqual(['Body']);
  });
});

describe('blocksFromDocx', () => {
  it('reads Word headings, paragraphs and tables in body order', async () => {
    const body =
      wordParagraph('3. Qualification', 'Heading1') +
      wordParagraph('3.2 Financial Capacity', 'Heading2') +
      wordParagraph('Turnover of at least USD 22.4 million.') +
      wordTable([
        ['Criterion', 'Requirement'],
        ['Turnover', 'USD 22.4m'],
      ]) +
      wordParagraph('3.3 Personnel', 'Heading2');
    const blocks = await blocksFromDocx(buildDocx(body));

    expect(blocks.map((entry) => [entry.kind, entry.level, entry.text.split('\n')[0]])).toEqual([
      ['text', 1, '3. Qualification'],
      ['text', 2, '3.2 Financial Capacity'],
      ['text', 0, 'Turnover of at least USD 22.4 million.'],
      ['table', 0, '| Criterion | Requirement |'],
      ['text', 2, '3.3 Personnel'],
    ]);
    expect(blocks[3]?.headingPath).toEqual(['3. Qualification', '3.2 Financial Capacity']);
  }, 60_000);

  it('refuses bytes that are not a zip', async () => {
    await expect(blocksFromDocx(Buffer.from('not a docx'))).rejects.toThrow(
      'cannot read DOCX structure',
    );
  });
});
