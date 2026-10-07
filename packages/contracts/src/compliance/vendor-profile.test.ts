import { describe, expect, it } from 'vitest';

import {
  ACADEMIC_DEGREE_LEVELS,
  appliesToAccount,
  collectionField,
  isVocabularyCode,
  PROFILE_COLLECTIONS,
  PROFILE_SCALAR_FIELDS,
  profileCollectionsFor,
  profileScalarFieldsFor,
} from './vendor-profile.js';

const keys = (specs: readonly { key: string }[]) => specs.map((spec) => spec.key);
const entities = (specs: readonly { entity: string }[]) => specs.map((spec) => spec.entity);

describe('profile fields per account type', () => {
  it('offers a company the M3 profile: legal, financials, projects, staff, integrity', () => {
    expect(keys(profileScalarFieldsFor('company'))).toEqual([
      'legal_name_latin',
      'legal_name_cyrillic',
      'legal_name_english',
      'former_names',
      'name_aliases',
      'country_of_incorporation',
      'date_established',
      'registration_number',
      'ownership_type',
      'state_share_pct',
      'core_business',
      'legal_registration',
      'local_presence',
      'liquid_assets',
      'bid_security',
      'fiscal_year_end',
      'staff_total',
      'staff_as_of',
      'working_languages',
      'not_debarred',
      'no_ongoing_sanction_proceedings',
      'no_conflict_of_interest',
      'pending_litigation',
      'government_relationships_declared',
      'declaration_signed_by_role',
      'declaration_signed_at',
    ]);
    expect(entities(profileCollectionsFor('company'))).toEqual([
      'contracts',
      'turnover',
      'registrations',
      'staff',
      'certificates',
      'equipment',
      'conflict_sources',
    ]);
  });

  it('keeps legacy fields out of the editor but known to the engine', () => {
    const contracts = profileCollectionsFor('company').find((spec) => spec.entity === 'contracts');
    expect(keys(contracts?.fields ?? [])).not.toContain('value');
    expect(collectionField('contracts', 'value')?.legacy).toBe(true);
    expect(keys(PROFILE_SCALAR_FIELDS)).toContain('annual_turnover_avg');
  });

  it('names a vocabulary for every code field, and only known vocabularies', () => {
    const specs = [...PROFILE_SCALAR_FIELDS, ...PROFILE_COLLECTIONS.flatMap((spec) => spec.fields)];
    for (const spec of specs.filter((field) => field.kind === 'code' || field.kind === 'codes')) {
      expect(spec.vocabulary, spec.key).toBeDefined();
    }
    expect(isVocabularyCode('firm_roles', 'jv_lead')).toBe(true);
    expect(isVocabularyCode('subsectors', 'water_supply')).toBe(true);
    expect(isVocabularyCode('subsectors', 'water supply')).toBe(false);
  });

  it('asks an expert about the person, not the firm', () => {
    expect(keys(profileScalarFieldsFor('expert'))).toEqual([
      'general_experience_years',
      'not_debarred',
      'no_conflict_of_interest',
      'academic_degree_level',
      'professional_certification',
      'nationality',
      'professional_license',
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
