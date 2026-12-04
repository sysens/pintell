import { describe, expect, it } from 'vitest';

import { jsonMessage, refusal, ScriptedClaude, turnText } from '../__fixtures__/claude.js';
import { parseSearchTerms, searchTerms, searchTermsRequest } from './search-terms.js';

describe('searchTermsRequest', () => {
  it('asks Claude Sonnet 5.5 at low effort for a list of queries, the question as the turn', () => {
    const request = searchTermsRequest('Ekspertga qanday tajriba talab qilinadi?');
    expect(request.model).toBe('claude-sonnet-5-5');
    expect(request.output_config).toMatchObject({ effort: 'low', format: { type: 'json_schema' } });
    expect(turnText(request)).toBe('Ekspertga qanday tajriba talab qilinadi?');
  });
});

describe('parseSearchTerms', () => {
  it('trims, drops quotes and repeats, and keeps at most four', () => {
    const text = JSON.stringify({
      queries: [
        ' "minimum qualifications" ',
        'Minimum qualifications',
        'years experience',
        '',
        'HVDC',
        'expert CV',
        'fifth',
      ],
    });
    expect(parseSearchTerms(text)).toEqual([
      'minimum qualifications',
      'years experience',
      'HVDC',
      'expert CV',
    ]);
  });

  it('is empty for anything but the asked shape', () => {
    expect(parseSearchTerms('not json')).toEqual([]);
    expect(parseSearchTerms(JSON.stringify({ terms: ['a'] }))).toEqual([]);
  });
});

describe('searchTerms', () => {
  it('logs the call as search and returns the queries', async () => {
    const claude = new ScriptedClaude([jsonMessage({ queries: ['bid security'] })]);
    await expect(searchTerms(claude, 'Kafolat summasi qancha?')).resolves.toEqual(['bid security']);
    expect(claude.features).toEqual(['search']);
  });

  it('returns no queries when Claude declines, so search keeps the question alone', async () => {
    await expect(searchTerms(new ScriptedClaude([refusal()]), 'savol')).resolves.toEqual([]);
  });
});
