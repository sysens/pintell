import { GROUNDING_STATES, type Grounding } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

import {
  groundingRate,
  isUsable,
  positionRequoter,
  sourceVerifier,
  verifyQuote,
} from './grounding.js';

/** One paragraph of a real notice body, as the column holds it: HTML with entities. */
const SOURCE =
  '<p>All Bids must be accompanied by a Bid Security of USD 280,000.00.</p>' +
  '<p>The Bidders&rsquo; qualification requirements include a minimum average ' +
  'annual turnover of USD 28,000,000.00 over the past three years.</p>';

describe('verifyQuote', () => {
  it('verifies a quote copied from the source', () => {
    expect(verifyQuote('a Bid Security of USD 280,000.00', SOURCE)).toBe('verified');
  });

  it('is not broken by markup and entities, because both sides share one canonical form', () => {
    expect(verifyQuote("The Bidders' qualification requirements include", SOURCE)).toBe('verified');
  });

  it('does not ground a paraphrase', () => {
    expect(
      verifyQuote('bidders must post a bid security of about 280 thousand dollars', SOURCE),
    ).toBe('not_found');
  });

  it('does not ground a plausible invented figure — the case the measurement exists for', () => {
    expect(verifyQuote('a Bid Security of USD 380,000.00', SOURCE)).toBe('not_found');
  });

  it('fails a missing quote or a missing source rather than deferring', () => {
    expect(verifyQuote('', SOURCE)).toBe('not_found');
    expect(verifyQuote(null, SOURCE)).toBe('not_found');
    expect(verifyQuote('a Bid Security', '')).toBe('not_found');
    expect(verifyQuote('a Bid Security', undefined)).toBe('not_found');
  });

  it('gives the same answers when one source is checked many times', () => {
    const verify = sourceVerifier(SOURCE);
    expect(verify('a Bid Security of USD 280,000.00')).toBe('verified');
    expect(verify('a Bid Security of USD 380,000.00')).toBe('not_found');
  });

  it('produces only states the grounding column stores', () => {
    expect(GROUNDING_STATES).toContain(verifyQuote('x', 'x'));
    expect(GROUNDING_STATES).toContain(verifyQuote('x', 'y'));
  });
});

describe('groundingRate', () => {
  const many = (state: Grounding, times: number): Grounding[] =>
    Array.from({ length: times }, () => state);

  it('divides verified by what was actually checked', () => {
    const rate = groundingRate([...many('verified', 9), 'not_found']);
    expect([rate.checked, rate.rate]).toEqual([10, 0.9]);
  });

  it('does not let unchecked rows inflate the rate', () => {
    const rate = groundingRate(['verified', 'not_found', ...many('unchecked', 50)]);
    expect([rate.checked, rate.rate, rate.total]).toEqual([2, 0.5, 52]);
  });

  it('has no rate, rather than zero, when nothing was checked', () => {
    expect(groundingRate(['unchecked', 'unchecked']).rate).toBeNull();
    expect(groundingRate([]).rate).toBeNull();
  });

  it('keeps the counts with the ratio', () => {
    expect(groundingRate(['verified', 'not_found'])).toEqual({
      verified: 1,
      notFound: 1,
      valueMismatch: 0,
      unchecked: 0,
      checked: 2,
      total: 2,
      rate: 0.5,
    });
  });

  it('counts a value mismatch as a miss, beside the quotes not found', () => {
    const rate = groundingRate(['verified', 'value_mismatch', 'not_found', 'verified']);
    expect([rate.valueMismatch, rate.checked, rate.rate]).toEqual([1, 4, 0.5]);
  });

  it('withholds only rows whose quote or numbers were not found', () => {
    expect([
      isUsable('verified'),
      isUsable('unchecked'),
      isUsable('not_found'),
      isUsable('value_mismatch'),
    ]).toEqual([true, true, false, false]);
  });
});

describe('positionRequoter', () => {
  /** One row of a staffing table as a PDF text layer hands it over: cells interleaved. */
  const TABLE =
    'Высшее техническое образование\n35 рабочих\n16 Инженер сметчик 1 (экономика в строительстве), стаж\n' +
    'дней\nработы не менее 10 лет.\nThe Road Safety Specialist of the Employer chairs the meeting. ' +
    'Team Leader with a minimum of 15 years of experience.';
  const requote = positionRequoter(TABLE);

  it('keeps a row whose quote skipped a stray cell, under words the source holds', () => {
    const quote =
      'Высшее техническое образование 35 рабочих 16 Инженер сметчик 1 (экономика в строительстве), стаж работы не менее 10 лет.';
    expect(verifyQuote(quote, TABLE)).toBe('not_found');
    const held = requote(quote, 'Инженер сметчик');
    expect(held).toBe(
      'Высшее техническое образование 35 рабочих 16 Инженер сметчик 1 (экономика в строительстве), стаж',
    );
    expect(verifyQuote(held, TABLE)).toBe('verified');
  });

  it('does not take a title printed elsewhere for a position asked for', () => {
    expect(
      requote(
        'The team shall include a Road Safety Specialist with 10 years of experience',
        'Road Safety Specialist',
      ),
    ).toBeNull();
  });

  it('does not ground a paraphrase by its opening words', () => {
    expect(requote('Team Leader with at least 15 years of experience', 'Team Leader')).toBeNull();
  });
});
