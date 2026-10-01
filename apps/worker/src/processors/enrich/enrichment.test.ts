import type { TeamLeadLookup, TeamLeadProfile } from '@pintell/ai/enrichment';
import type { FetchOutcome } from '@pintell/documents/fetch';
import { describe, expect, it } from 'vitest';

import { isLiveOutcome, livenessProbe } from './liveness.js';
import { emailChange, type StoredTeamLead, teamLeadUpdate } from './team-lead-update.js';
import { websiteStep } from './enrich-websites.handler.js';

const now = new Date('2026-09-24T08:00:00.000Z');

function profile(overrides: Partial<TeamLeadProfile> = {}): TeamLeadProfile {
  return {
    title: 'Senior Transport Specialist',
    unit: 'Transport GP',
    location: 'Tashkent',
    email: 'mkak@worldbank.org',
    emailSource: 'pattern',
    emailConfidence: 0.5,
    links: [],
    summary: 'Leads transport operations in Central Asia.',
    source: 'ai_web_search',
    ...overrides,
  };
}

function person(overrides: Partial<StoredTeamLead> = {}): StoredTeamLead {
  return {
    key: 'mohini kak',
    name: 'Mohini Kak',
    title: null,
    unit: null,
    dutyStation: null,
    email: null,
    emailSource: null,
    ...overrides,
  };
}

describe('team-lead enrichment', () => {
  it('fills an empty address with the pattern candidate, labelled as such', () => {
    const lookup: TeamLeadLookup = { status: 'checked', profile: profile() };
    expect(emailChange(person(), lookup)).toEqual({
      address: 'mkak@worldbank.org',
      source: 'pattern',
      confidence: 0.5,
    });
  });

  it('writes the pattern even when the search could not run, and marks the person enriched', () => {
    const lookup: TeamLeadLookup = {
      status: 'skipped',
      reason: 'invalid_name',
      profile: profile({ summary: null }),
    };
    const update = teamLeadUpdate(person(), lookup, [], now);
    expect(update.email?.source).toBe('pattern');
    expect(update.enrichedAt).toEqual(now);
  });

  it('leaves the person due after a transient failure', () => {
    const lookup: TeamLeadLookup = {
      status: 'skipped',
      reason: 'rate_limited',
      profile: profile(),
    };
    expect(teamLeadUpdate(person(), lookup, [], now).enrichedAt).toBeNull();
  });

  it('replaces a pattern address with one printed on a Bank page, never the reverse', () => {
    const printed: TeamLeadLookup = {
      status: 'checked',
      profile: profile({
        email: 'mohini.kak@worldbank.org',
        emailSource: 'verified',
        emailConfidence: 0.9,
      }),
    };
    const patterned = person({ email: 'mkak@worldbank.org', emailSource: 'pattern' });
    expect(emailChange(patterned, printed)).toEqual({
      address: 'mohini.kak@worldbank.org',
      source: 'verified',
      confidence: 0.9,
    });
    const verified = person({ email: 'mohini.kak@worldbank.org', emailSource: 'verified' });
    expect(emailChange(verified, { status: 'checked', profile: profile() })).toBeNull();
  });

  it('never stores a "verified" address outside the staff domain', () => {
    const lookup: TeamLeadLookup = {
      status: 'checked',
      profile: profile({ email: 'mohini@gmail.com', emailSource: 'verified' }),
    };
    expect(
      emailChange(person({ email: 'mkak@worldbank.org', emailSource: 'pattern' }), lookup),
    ).toBeNull();
  });

  it('keeps first-party titles from the Bank page over a search answer', () => {
    const update = teamLeadUpdate(
      person({ title: 'Lead Economist' }),
      { status: 'checked', profile: profile() },
      [{ kind: 'profile', url: 'https://www.worldbank.org/en/about/people/m/mohini-kak' }],
      now,
    );
    expect(update).toMatchObject({
      title: 'Lead Economist',
      unit: 'Transport GP',
      dutyStation: 'Tashkent',
    });
    expect(update.links).toHaveLength(1);
  });
});

describe('website lookups', () => {
  it('records found and not-found answers, and stops the batch on an outage', () => {
    expect(
      websiteStep({ status: 'found', url: 'https://pearl.test', source: 'ai_web_search' }),
    ).toEqual({
      action: 'record',
      url: 'https://pearl.test',
      outcome: 'found',
    });
    expect(websiteStep({ status: 'not_found', reason: 'hedged' })).toMatchObject({
      action: 'record',
      url: null,
    });
    expect(websiteStep({ status: 'skipped', reason: 'rate_limited' })).toEqual({
      action: 'stop',
      outcome: 'rate_limited',
    });
    expect(websiteStep({ status: 'skipped', reason: 'invalid_name' })).toMatchObject({
      action: 'record',
    });
  });
});

describe('liveness', () => {
  it('counts a slow or rude host as live and a dead or forbidden one as not', () => {
    const cases: [FetchOutcome, boolean][] = [
      [{ kind: 'unreachable', reason: 'timeout', detail: '' }, true],
      [{ kind: 'unreachable', reason: 'http_error', status: 500, detail: '' }, true],
      [{ kind: 'access_denied', finalUrl: 'https://x.test', status: 403, detail: '' }, true],
      [{ kind: 'rejected', reason: 'too_large', detail: '' }, true],
      [{ kind: 'unreachable', reason: 'dns_failure', detail: '' }, false],
      [{ kind: 'unreachable', reason: 'connect_failed', detail: '' }, false],
      [{ kind: 'rejected', reason: 'forbidden_address', detail: '' }, false],
    ];
    for (const [outcome, live] of cases) {
      expect(isLiveOutcome(outcome)).toBe(live);
    }
  });

  it('probes through the SSRF-safe fetcher it is given', async () => {
    const asked: string[] = [];
    const probe = livenessProbe(
      {
        fetch: (url: string) => {
          asked.push(url);
          return Promise.resolve({
            kind: 'unreachable',
            reason: 'dns_failure',
            detail: 'NXDOMAIN',
          } as const);
        },
      },
      new AbortController().signal,
    );
    await expect(probe('https://ghost.test')).resolves.toBe(false);
    expect(asked).toEqual(['https://ghost.test']);
  });
});
