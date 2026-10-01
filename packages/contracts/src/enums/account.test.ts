import { describe, expect, it } from 'vitest';

import {
  ACCOUNT_KINDS,
  ACCOUNT_TYPES,
  accountTypeOf,
  companyKindSchema,
  kindFitsAccountType,
} from './account.js';
import { ORGANIZATION_KINDS } from './platform.js';

describe('accountTypeOf', () => {
  it('reads an individual consultant as an expert and every other kind as a company', () => {
    expect(accountTypeOf('individual')).toBe('expert');
    expect(accountTypeOf('firm')).toBe('company');
    expect(accountTypeOf('contractor')).toBe('company');
  });

  it('treats an organization without a declared kind as a company', () => {
    expect(accountTypeOf(null)).toBe('company');
  });

  it('agrees with the kinds each account type may declare', () => {
    for (const kind of ORGANIZATION_KINDS) {
      const owners = ACCOUNT_TYPES.filter((type) => ACCOUNT_KINDS[type].includes(kind));
      expect(owners).toEqual([accountTypeOf(kind)]);
    }
  });
});

describe('kindFitsAccountType', () => {
  it('never lets a company be an individual, nor an expert a firm', () => {
    expect(kindFitsAccountType('individual', 'company')).toBe(false);
    expect(kindFitsAccountType('firm', 'expert')).toBe(false);
    expect(kindFitsAccountType('contractor', 'company')).toBe(true);
    expect(kindFitsAccountType('individual', 'expert')).toBe(true);
  });

  it('offers companies only the company kinds', () => {
    expect(companyKindSchema.options).toEqual(['firm', 'contractor']);
    expect(companyKindSchema.safeParse('individual').success).toBe(false);
  });
});
