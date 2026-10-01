import { ApiError, type GenerateContentParameters, GenerateContentResponse } from '@google/genai';
import { describe, expect, it } from 'vitest';

import { message, refusal, ScriptedClaude, textBlock } from '../__fixtures__/claude.js';
import { ScriptedSearch } from './__fixtures__/search.js';
import { ClaudeSearchProvider } from './claude-search.js';
import { GeminiSearchProvider } from './gemini-search.js';
import { selectSearchProvider } from './search-provider.js';
import { extractUrl, findCompanyWebsite, isPlausibleCompanyUrl } from './website.js';

const live = () => Promise.resolve(true);

describe('website plausibility', () => {
  it('rejects search engines, directories, social networks and junk schemes', () => {
    for (const url of [
      'https://www.google.com/search?q=x',
      'https://www.google.co.uz/maps',
      'https://linkedin.com/company/x',
      'https://en.wikipedia.org/wiki/Acme',
      'ftp://example.com',
      'not-a-url',
      'https://localhost',
      'https://192.168.0.1',
    ]) {
      expect(isPlausibleCompanyUrl(url), url).toBe(false);
    }
  });

  it('accepts a company domain, including ones the legacy substring test rejected', () => {
    expect(isPlausibleCompanyUrl('https://gloryoffice.com.bd')).toBe(true);
    expect(isPlausibleCompanyUrl('https://www.fedex.com')).toBe(true);
  });

  it('extracts a URL or a bare domain, and nothing from NONE', () => {
    expect(extractUrl('https://acme.uz.')).toBe('https://acme.uz');
    expect(extractUrl('acme-group.kz')).toBe('https://acme-group.kz');
    expect(extractUrl('NONE')).toBeNull();
    expect(extractUrl('I could not find it')).toBeNull();
  });
});

describe('findCompanyWebsite', () => {
  it('stores a found, plausible and live website', async () => {
    const search = new ScriptedSearch(['https://gloryoffice.com.bd']);
    const lookup = await findCompanyWebsite(
      search,
      { companyName: 'Glory Office', country: 'Bangladesh' },
      { isLive: live },
    );
    expect(lookup).toEqual({
      status: 'found',
      url: 'https://gloryoffice.com.bd',
      source: 'ai_web_search',
    });
    expect(search.requests[0]?.prompt).toContain('Country: Bangladesh');
  });

  it('records a checked miss when the model declines, answers junk, or the site is dead', async () => {
    const run = (answer: string, isLive = live) =>
      findCompanyWebsite(new ScriptedSearch([answer]), { companyName: 'Acme Trading' }, { isLive });
    expect(await run('')).toEqual({ status: 'not_found', reason: 'declined' });
    expect(await run('NONE')).toEqual({ status: 'not_found', reason: 'no_url' });
    expect(await run('The website appears to be https://acme.uz')).toEqual({
      status: 'not_found',
      reason: 'hedged',
    });
    expect(await run('https://www.linkedin.com/company/acme')).toEqual({
      status: 'not_found',
      reason: 'implausible',
    });
    expect(await run('https://hwgrp.com', () => Promise.resolve(false))).toEqual({
      status: 'not_found',
      reason: 'unreachable',
    });
  });

  it('skips, without a search, a field label mistaken for a name, or no provider', async () => {
    const search = new ScriptedSearch([]);
    expect(await findCompanyWebsite(search, { companyName: 'Name:' }, { isLive: live })).toEqual({
      status: 'skipped',
      reason: 'invalid_name',
    });
    expect(
      await findCompanyWebsite(null, { companyName: 'Acme Trading' }, { isLive: live }),
    ).toEqual({ status: 'skipped', reason: 'no_provider' });
    expect(search.requests).toHaveLength(0);
  });

  it('skips on a transient failure so the next cycle retries', async () => {
    const lookup = await findCompanyWebsite(
      new ScriptedSearch([{ failure: 'rate_limited' }]),
      { companyName: 'Acme Trading' },
      { isLive: live },
    );
    expect(lookup).toEqual({ status: 'skipped', reason: 'rate_limited' });
  });
});

describe('provider selection', () => {
  const gemini = new ScriptedSearch([]);
  const claude = new ClaudeSearchProvider(new ScriptedClaude([]));

  it('prefers the free provider on auto and never falls back to the paid one', () => {
    expect(selectSearchProvider('auto', { gemini, anthropic: claude })).toBe(gemini);
    expect(selectSearchProvider('auto', { gemini: null, anthropic: claude })).toBeNull();
  });

  it('honours an explicit choice, and does not fall through when it is not configured', () => {
    expect(selectSearchProvider('anthropic', { gemini, anthropic: claude })).toBe(claude);
    expect(selectSearchProvider('gemini', { gemini: null, anthropic: claude })).toBeNull();
  });
});

describe('Gemini search', () => {
  it('asks for a grounded answer and returns its text', async () => {
    const calls: GenerateContentParameters[] = [];
    const response = new GenerateContentResponse();
    response.candidates = [
      { content: { role: 'model', parts: [{ text: 'TITLE: Senior Economist' }] } },
    ];
    const provider = new GeminiSearchProvider({
      generateContent: (params) => {
        calls.push(params);
        return Promise.resolve(response);
      },
    });
    const answer = await provider.searchAnswer({ system: 'sys', prompt: 'who?', maxSearches: 3 });
    expect(answer).toMatchObject({ ok: true, text: 'TITLE: Senior Economist' });
    expect(calls[0]?.config?.systemInstruction).toBe('sys');
    expect(calls[0]?.config?.tools).toEqual([{ googleSearch: {} }]);
  });

  it('turns an API error into data', async () => {
    const provider = new GeminiSearchProvider({
      generateContent: () => Promise.reject(new ApiError({ message: 'quota', status: 429 })),
    });
    expect(await provider.searchAnswer({ system: 's', prompt: 'p', maxSearches: 1 })).toMatchObject(
      {
        ok: false,
        reason: 'rate_limited',
      },
    );
  });
});

describe('Claude search', () => {
  it('answers from its text blocks only and bills the searches', async () => {
    const results = message(null, {
      content: [textBlock('TITLE: Senior Economist')],
    });
    results.usage.server_tool_use = { web_search_requests: 2, web_fetch_requests: 0 };
    const client = new ScriptedClaude([results]);
    const answer = await new ClaudeSearchProvider(client).searchAnswer({
      system: 's',
      prompt: 'who?',
      maxSearches: 3,
    });
    expect(answer).toMatchObject({
      ok: true,
      text: 'TITLE: Senior Economist',
      webSearchRequests: 2,
    });
    expect(client.request(0).tools).toEqual([
      { type: 'web_search_20260209', name: 'web_search', max_uses: 3 },
    ]);
    expect(client.request(0).output_config?.format).toBeUndefined();
  });

  it('resumes a paused turn by sending it back', async () => {
    const paused = message(null, { stopReason: 'pause_turn', content: [textBlock('Searching')] });
    const client = new ScriptedClaude([paused, message('https://acme.uz')]);
    const answer = await new ClaudeSearchProvider(client).searchAnswer({
      system: 's',
      prompt: 'p',
      maxSearches: 3,
    });
    expect(answer).toMatchObject({ ok: true, text: 'https://acme.uz' });
    expect(client.request(1).messages.map((turn) => turn.role)).toEqual(['user', 'assistant']);
  });

  it('treats a refusal as an empty answer, not an error', async () => {
    const answer = await new ClaudeSearchProvider(new ScriptedClaude([refusal()])).searchAnswer({
      system: 's',
      prompt: 'p',
      maxSearches: 1,
    });
    expect(answer).toMatchObject({ ok: true, text: '' });
  });
});
