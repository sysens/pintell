import { describe, expect, it } from 'vitest';

import {
  ACADEMIC_DEGREE_LEVELS,
  appliesToAccount,
  PROFILE_COLLECTIONS,
  PROFILE_SCALAR_FIELDS,
  profileCollectionsFor,
  profileScalarFieldsFor,
} from './vendor-profile.js';

const keys = (specs: readonly { key: string }[]) => specs.map((spec) => spec.key);
const entities = (specs: readonly { entity: string }[]) => specs.map((spec) => spec.entity);

describe('profile fields per account type', () => {
  it('keeps the company editor exactly as it was', () => {
    expect(keys(profileScalarFieldsFor('company'))).toEqual([
      'annual_turnover_avg',
      'liquid_assets',
      'bid_security',
      'general_experience_years',
      'audited_financial_statements_years',
      'legal_registration',
      'not_debarred',
      'pending_litigation',
      'local_presence',
    ]);
    expect(entities(profileCollectionsFor('company'))).toEqual([
      'contracts',
      'experts',
      'certificates',
      'equipment',
    ]);
  });

  it('asks an expert about the person, not the firm', () => {
    expect(keys(profileScalarFieldsFor('expert'))).toEqual([
      'general_experience_years',
      'not_debarred',
      'academic_degree_level',
      'professional_certification',
      'professional_license',
      'no_conflict_of_interest',
    ]);
    expect(entities(profileCollectionsFor('expert'))).toEqual([
      'certificates',
      'languages',
      'assignments',
      'education',
    ]);
  });

  it('offers every field and collection to at least one account', () => {
    for (const spec of [...PROFILE_SCALAR_FIELDS, ...PROFILE_COLLECTIONS]) {
      expect(
        appliesToAccount(spec.appliesTo, 'company') || appliesToAccount(spec.appliesTo, 'expert'),
      ).toBe(true);
    }
  });

  it('keeps keys unique within the scalars and within each collection', () => {
    expect(new Set(keys(PROFILE_SCALAR_FIELDS)).size).toBe(PROFILE_SCALAR_FIELDS.length);
    expect(new Set(entities(PROFILE_COLLECTIONS)).size).toBe(PROFILE_COLLECTIONS.length);
    for (const collection of PROFILE_COLLECTIONS) {
      expect(new Set(keys(collection.fields)).size).toBe(collection.fields.length);
    }
  });

  it('documents the degree scale as 0 none … 3 doctorate', () => {
    const degree = PROFILE_SCALAR_FIELDS.find((spec) => spec.key === 'academic_degree_level');
    expect(degree?.kind).toBe('number');
    expect(degree?.options).toEqual([0, 1, 2, 3]);
    expect(ACADEMIC_DEGREE_LEVELS).toEqual({ none: 0, bachelor: 1, master: 2, doctorate: 3 });
  });

  it('returns the same array on every call, so it can be a hook dependency', () => {
    expect(profileScalarFieldsFor('expert')).toBe(profileScalarFieldsFor('expert'));
    expect(profileCollectionsFor('company')).toBe(profileCollectionsFor('company'));
  });
});
