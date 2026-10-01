import { describe, expect, it } from 'vitest';

import { canonical } from './canonical.js';
import { htmlToText, splitHtmlBlocks, tokenizeHtml } from './html.js';

describe('tokenizeHtml', () => {
  it('separates text from tags and lower-cases tag names', () => {
    expect(tokenizeHtml('<P Class="a">Hi</P>')).toEqual([
      { type: 'tag', name: 'p', closing: false },
      { type: 'text', text: 'Hi' },
      { type: 'tag', name: 'p', closing: true },
    ]);
  });

  it('drops comments, doctypes and processing instructions', () => {
    expect(htmlToText('<!DOCTYPE html>a<!-- note -->b<?xml x?>c')).toBe('abc');
  });

  it('drops the content of script and style elements, which is never visible text', () => {
    expect(htmlToText('a<script>if (x<y) { go(); }</script>b<style>p>i{}</style>c')).toBe('abc');
  });

  it('skips a quoted attribute value containing a closing bracket', () => {
    expect(htmlToText('<a title="a > b" href=\'x>y\'>link</a>')).toBe('link');
  });

  it('treats a quote outside an attribute value as an ordinary character', () => {
    expect(htmlToText("<p class=x'>text</p>")).toBe(' text. ');
  });

  it('leaves a less-than sign that opens no tag as text', () => {
    expect(htmlToText('5 < 10 and 3<4')).toBe('5 < 10 and 3<4');
  });

  it('drops an unterminated tag to the end, as an HTML5 tokenizer does', () => {
    expect(htmlToText('before <a href="x')).toBe('before ');
    expect(htmlToText('before <p class=x')).toBe('before ');
  });

  it('scans adversarial markup in linear time', () => {
    const hostile = '<a'.repeat(200_000);
    const started = performance.now();
    expect(htmlToText(`text ${hostile}`)).toBe('text ');
    expect(htmlToText('<a x="'.repeat(50_000))).toBe('');
    expect(performance.now() - started).toBeLessThan(2_000);
  });

  it('drops an unterminated comment to the end, as a browser would', () => {
    expect(htmlToText('a<!-- never closed')).toBe('a');
  });
});

describe('splitHtmlBlocks', () => {
  it('cuts at sentence breaks and names the block each piece renders as', () => {
    const blocks = splitHtmlBlocks('<h2>Scope</h2><p>Works.</p><ul><li>First</li></ul>');
    expect(blocks.map((block) => block.tag)).toEqual(['h3', 'p', 'li', 'p', 'p']);
    expect(blocks.map((block) => block.text.trim()).filter(Boolean)).toEqual([
      'Scope',
      'Works.',
      'First',
    ]);
  });

  it('produces pieces whose canonical form lies inside the canonical whole', () => {
    const raw =
      '<div><p>Uzbekistan Digital Inclusion Project </p><p>Credit No: 7425-UZ.</p></div>' +
      '<p>Bidders&rsquo; turnover<br>USD&nbsp;5m</p>';
    const whole = canonical(raw);
    for (const block of splitHtmlBlocks(raw)) {
      expect(whole).toContain(canonical(block.text));
    }
  });

  it('returns one block for text without markup', () => {
    expect(splitHtmlBlocks('plain text')).toEqual([{ tag: 'p', text: 'plain text' }]);
  });
});
