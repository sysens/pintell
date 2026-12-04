import { jsonValueSchema, positionProfileShape } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

import { resolve, validate } from '../__fixtures__/json-schema.js';
import type { StructuredSchema } from '../core/structured-schema.js';
import { answerPayload, expertRow, SILENT_PROFILE } from './__fixtures__/answers.js';
import { extractionEnvelopeSchema, normaliseEnvelope } from './normalise.js';
import { extractionOutputFormat } from './output-schema.js';

// What a Request for Proposals states about a position (contracts
// `positionProfileShape`), as the model writes it and as the pipeline keeps it.
// The rows below are shaped like the sample RFPs the fields were designed from.

const ROLES = ['team-leader'];
const SCHEMA = extractionOutputFormat({ roleSlugs: ROLES, withScopeSummary: false });
const PROFILE_FIELDS = Object.keys(positionProfileShape);

function positionSchema(): StructuredSchema {
  const items = SCHEMA.properties?.expertPositions?.items;
  const item = items?.$ref === undefined ? items : resolve(SCHEMA, items.$ref);
  if (item === undefined) {
    throw new Error('expertPositions has no item schema');
  }
  return item;
}

function read(rows: readonly ReturnType<typeof expertRow>[]) {
  const payload = jsonValueSchema.parse(
    JSON.parse(JSON.stringify(answerPayload({ expertPositions: [...rows] }))),
  );
  expect(validate(SCHEMA, payload)).toEqual([]);
  return normaliseEnvelope(extractionEnvelopeSchema.parse(payload), {
    roleSlugs: ROLES,
    excludeKeys: new Set(),
  });
}

describe('the position profile on the wire', () => {
  const properties = positionSchema().properties ?? {};

  it('asks for every field of the contracts profile', () => {
    for (const field of PROFILE_FIELDS) {
      expect(Object.keys(properties)).toContain(field);
    }
  });

  it('adds no union-typed and no optional parameter: the API allows 16 and 24 per request', () => {
    // Silence is an empty string, a zero or `not_stated`. A nullable field is
    // an `anyOf` (or a type array), and thirteen more would be refused.
    const unions = Object.entries(properties)
      .filter(([, schema]) => schema.anyOf !== undefined || Array.isArray(schema.type))
      .map(([name]) => name);
    expect(unions.filter((name) => PROFILE_FIELDS.includes(name))).toEqual([]);
    expect(unions.sort()).toEqual([
      'assessment',
      'minimumQualifications',
      'personMonths',
      'roleSlug',
    ]);
    expect([...(positionSchema().required ?? [])].sort()).toEqual(Object.keys(properties).sort());
  });
});

describe('reading a position profile', () => {
  it('keeps what a Terms of Reference states, split as the document splits it', () => {
    const output = read([
      expertRow('Team Leader / Engineer’s Representative', 'team-leader', 'K-1 Team Leader', {
        personMonths: 22.5,
        assessment: 'scored',
        code: 'K-1',
        isKeyExpert: 'yes',
        isTeamLeader: true,
        maxPoints: 30,
        education: 'University degree in Highway or Civil Engineering',
        generalExperienceYears: 15,
        specificExperienceYears: 10,
        specificExperience: 'Supervision of road rehabilitation under FIDIC Red Book',
        similarAssignments: 2,
        similarAssignmentYears: 2,
        languageRequirements: 'Sound English; experience in the European Region',
      }),
    ]);
    expect(output.rejected).toEqual([]);
    expect(output.expertPositions[0]).toMatchObject({
      code: 'K-1',
      staffGroup: null,
      isKeyExpert: true,
      expertOrigin: null,
      isTeamLeader: true,
      maxPoints: 30,
      generalExperienceYears: 15,
      specificExperienceYears: 10,
      similarAssignments: 2,
      similarAssignmentYears: 2,
    });
  });

  it('turns every silence into a null, never into a zero or an empty string', () => {
    const [position] = read([expertRow('Surveyor', null, 'Surveyor')]).expertPositions;
    for (const field of PROFILE_FIELDS.filter((name) => name !== 'isTeamLeader')) {
      expect(position).toHaveProperty(field, null);
    }
    expect(position?.isTeamLeader).toBe(false);
  });

  it('reads two team lists of one document as separate positions', () => {
    const output = read([
      expertRow('Environmental Expert', null, 'Design K-8 Environmental Expert', {
        code: 'K-8',
        staffGroup: 'Design',
        maxPoints: 3,
      }),
      expertRow('Environmental Expert', null, 'Supervision K-6 Environmental Expert', {
        code: 'K-6',
        staffGroup: 'Supervision',
        expertOrigin: 'national',
        maxPoints: 3,
        isKeyExpert: 'no',
      }),
    ]);
    expect(
      output.expertPositions.map((position) => [
        position.staffGroup,
        position.code,
        position.expertOrigin,
        position.isKeyExpert,
      ]),
    ).toEqual([
      ['Design', 'K-8', null, null],
      ['Supervision', 'K-6', 'national', false],
    ]);
  });

  it('takes a figure no document states as no answer, and keeps the position', () => {
    const output = read([
      expertRow('Geologist', null, 'Geologist', {
        maxPoints: 5000,
        generalExperienceYears: 250,
        specificExperienceYears: 8,
        similarAssignments: 0,
        similarAssignmentYears: 1.5,
      }),
    ]);
    expect(output.rejected).toEqual([]);
    expect(output.expertPositions[0]).toMatchObject({
      maxPoints: null,
      generalExperienceYears: null,
      specificExperienceYears: 8,
      similarAssignments: null,
      similarAssignmentYears: 1.5,
    });
  });

  // Sample 03 (the Russian copy of 02) filed "не менее 5 лет" as specific; the English copy as general.
  it('files a lone figure as general experience, whichever field the model put it in', () => {
    const output = read([
      expertRow('Public Consultation Specialist', null, 'Public Consultation Specialist', {
        generalExperienceYears: 0,
        specificExperienceYears: 5,
        specificExperience: 'public consultations, surveys and focus groups',
      }),
      expertRow('GIS Specialist', null, 'GIS Specialist', {
        generalExperienceYears: 5,
        specificExperienceYears: 3,
      }),
    ]);
    expect(
      output.expertPositions.map((position) => [
        position.generalExperienceYears,
        position.specificExperienceYears,
        position.specificExperience,
      ]),
    ).toEqual([
      [5, null, 'public consultations, surveys and focus groups'],
      [5, 3, null],
    ]);
  });

  // Samples 08 and 15 give inputs in working days ("40 рабочих дней"); 05 and 17 number their table rows.
  it('reads working days as person-months, and a row number as no code', () => {
    const output = read([
      expertRow('Лаборант', null, 'Лаборант', { code: '10', personDays: 40 }),
      expertRow('Team Leader', null, 'Team Leader', {
        code: 'K-1',
        personMonths: 6,
        personDays: 132,
      }),
      expertRow('Geologist', null, 'Geologist', { code: '11.3' }),
    ]);
    expect(
      output.expertPositions.map((position) => [position.code, position.personMonths]),
    ).toEqual([
      [null, 1.8],
      ['K-1', 6],
      [null, null],
    ]);
  });

  it('still reads an answer written before the profile existed', () => {
    const before = Object.fromEntries(
      Object.entries(expertRow('Team Leader', 'team-leader', 'A Team Leader')).filter(
        ([field]) => !(field in SILENT_PROFILE),
      ),
    );
    const envelope = extractionEnvelopeSchema.parse(answerPayload({ expertPositions: [before] }));
    const output = normaliseEnvelope(envelope, { roleSlugs: ROLES, excludeKeys: new Set() });
    expect(output.rejected).toEqual([]);
    expect(output.expertPositions[0]).toMatchObject({
      title: 'Team Leader',
      maxPoints: null,
      isTeamLeader: false,
    });
  });
});
