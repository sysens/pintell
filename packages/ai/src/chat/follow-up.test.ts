import { describe, expect, it } from 'vitest';

import type { ChatTurn } from './build-request.js';
import { FOLLOW_UP_WORDS, RETRIEVAL_QUERY_MAX_CHARS, retrievalQuery } from './follow-up.js';

const THREAD: ChatTurn[] = [
  { role: 'user', text: 'Toshkentdagi suv taʼminoti tenderi qanday tajriba talab qiladi?' },
  { role: 'assistant', text: 'Ikki oʻxshash shartnoma talab qilinadi.' },
];

describe('retrievalQuery', () => {
  it('joins a short follow-up to the previous question', () => {
    expect(retrievalQuery('va uning muddati qachon?', THREAD)).toBe(
      'Toshkentdagi suv taʼminoti tenderi qanday tajriba talab qiladi? va uning muddati qachon?',
    );
  });

  it('leaves a question with its own subject alone', () => {
    const question = 'Which road construction tenders in Kyrgyzstan close this month?';
    expect(question.split(' ').length).toBeGreaterThan(FOLLOW_UP_WORDS);
    expect(retrievalQuery(question, THREAD)).toBe(question);
  });

  it('counts six words as a fragment and seven as a question', () => {
    expect(retrievalQuery('one two three four five six', THREAD)).not.toBe(
      'one two three four five six',
    );
    expect(retrievalQuery('one two three four five six seven', THREAD)).toBe(
      'one two three four five six seven',
    );
  });

  it('keeps the question when there is no earlier question to lean on', () => {
    expect(retrievalQuery('And the deadline?', [])).toBe('And the deadline?');
    expect(
      retrievalQuery('And the deadline?', [
        { role: 'assistant', text: 'Two contracts.' },
        { role: 'user', text: '   ' },
      ]),
    ).toBe('And the deadline?');
  });

  it('uses the latest question, not the first', () => {
    const thread: ChatTurn[] = [
      ...THREAD,
      { role: 'user', text: 'What about the ADB road project?' },
      { role: 'assistant', text: 'It closes in October.' },
    ];
    expect(retrievalQuery('Bid security?', thread)).toBe(
      'What about the ADB road project? Bid security?',
    );
  });

  it('caps the joined query', () => {
    const long: ChatTurn[] = [{ role: 'user', text: 'word '.repeat(200) }];
    expect(retrievalQuery('and the deadline?', long)).toHaveLength(RETRIEVAL_QUERY_MAX_CHARS);
  });
});
