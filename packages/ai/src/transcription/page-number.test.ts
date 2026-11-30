import { describe, expect, it } from 'vitest';

import { withoutPageNumber } from './page-number.js';

describe('withoutPageNumber', () => {
  it('takes out the number printed below the page, so a sentence can run on to the next', () => {
    // Page 6 of a real scan, as its transcription ended it.
    const page = 'не менее трёх аналогичных заданий за последние 10\n\n6';
    expect(withoutPageNumber(page, 6)).toBe('не менее трёх аналогичных заданий за последние 10');
  });

  it('knows the usual ways a page number is printed, above the page or below it', () => {
    for (const printed of [
      '6',
      '- 6 -',
      '— 6 —',
      'Page 6',
      'page 6 of 9',
      'p. 6',
      '6 / 9',
      'Стр. 6',
      'стр. 6 из 9',
      'Страница 6',
      '6-bet',
      'Sahifa 6',
    ]) {
      expect(withoutPageNumber(`Team Leader\n${printed}`, 6)).toBe('Team Leader');
      expect(withoutPageNumber(`${printed}\nTeam Leader`, 6)).toBe('Team Leader');
    }
  });

  it('leaves a number that is not this page’s, or that stands inside the text', () => {
    // Page 7 of the PDF numbered 6 in print: the prompt's to leave out, not a guess here.
    expect(withoutPageNumber('Team Leader\n\n6', 7)).toBe('Team Leader\n\n6');
    expect(withoutPageNumber('Positions:\n6\nTeam Leader', 6)).toBe('Positions:\n6\nTeam Leader');
    expect(withoutPageNumber('опыт не менее\n6 лет', 6)).toBe('опыт не менее\n6 лет');
    expect(withoutPageNumber('Total | 6', 6)).toBe('Total | 6');
  });

  it('leaves a page that holds nothing but its number without text', () => {
    expect(withoutPageNumber('\n3\n', 3)).toBe('');
  });
});
