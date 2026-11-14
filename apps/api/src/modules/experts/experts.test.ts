import {
  EMPTY_POSITION_PROFILE,
  expertDirectoryCardSchema,
  expertDirectoryQuerySchema,
} from '@pintell/contracts';
import { PgDialect } from 'drizzle-orm/pg-core';
import { describe, expect, it } from 'vitest';

import { containsPattern, degreesFrom, expertConditions, levelsFrom } from './expert-filters.js';
import {
  type EngagementRow,
  experienceYears,
  highestDegree,
  latestJob,
  toCards,
} from './expert-view.js';
import { visiblePositions } from './tender-experts.service.js';

const dialect = new PgDialect({ casing: 'snake_case' });
const TERM = '88888888-8888-4888-8888-888888888888';

function rendered(filters: Record<string, string | string[]>, skip?: 'skill' | 'language') {
  const query = expertDirectoryQuerySchema.parse(filters);
  return expertConditions(query, skip).map((condition) => dialect.sqlToQuery(condition));
}

describe('expert directory filters', () => {
  it('reads degree and language level as minimums', () => {
    expect(degreesFrom('master')).toEqual(['master', 'phd']);
    expect(levelsFrom('B2')).toEqual(['B2', 'C1', 'C2']);
  });

  it('escapes LIKE wildcards in the text search', () => {
    expect(containsPattern('50%_off')).toBe('%50\\%\\_off%');
  });

  it('narrows with one EXISTS per relation, never a join that repeats people', () => {
    const [skill] = rendered({ skill: [TERM] });
    expect(skill?.sql).toMatch(/^exists \(select 1 from "expert_term_links"/);
    expect(skill?.params).toEqual([TERM]);
  });

  it('leaves a facet own filter out when counting that facet', () => {
    expect(rendered({ skill: [TERM], role: 'team-leader' }, 'skill')).toHaveLength(1);
    expect(rendered({ skill: [TERM], role: 'team-leader' })).toHaveLength(2);
  });

  it('matches nothing for an id that cannot be a term', () => {
    const [condition] = rendered({ company: 'not-a-uuid' });
    expect(condition?.sql).toBe('false');
  });

  it('reads language, level and proficiency as one spoken language', () => {
    const [spoken] = rendered({ language: TERM, languageLevel: 'C1', proficiency: 'professional' });
    expect(spoken?.sql).toContain('"expert_languages"."language_term_id" in ($1)');
    expect(spoken?.params).toEqual([TERM, 'C1', 'C2', 'professional']);
    const withoutLanguage = rendered({ language: TERM, languageLevel: 'C1' }, 'language');
    expect(withoutLanguage[0]?.params).toEqual(['C1', 'C2']);
  });

  it('matches anyone speaking one of several languages, and nothing for a bad id', () => {
    const other = '99999999-9999-4999-8999-999999999999';
    const [spoken] = rendered({ language: [TERM, other] });
    expect(spoken?.sql).toContain('"expert_languages"."language_term_id" in ($1, $2)');
    expect(rendered({ language: 'english' })[0]?.sql).toContain('false');
  });

  it('filters minimum experience on the dated span in days', () => {
    const [years] = rendered({ minExperienceYears: '10' });
    expect(years?.params).toContain(3653);
  });

  it('ANDs one condition per search word, up to the cap', () => {
    expect(rendered({ q: 'water engineer tashkent' })).toHaveLength(3);
  });
});

describe('expert cards', () => {
  it('merges overlapping engagements when counting years of experience', () => {
    expect(
      experienceYears(
        [
          { startDate: '2010-01-01', endDate: '2015-01-01' },
          { startDate: '2012-01-01', endDate: '2016-01-01' },
          { startDate: '2020-01-01', endDate: null },
          { startDate: null, endDate: '2019-01-01' },
        ],
        '2026-01-01',
      ),
    ).toBe(12);
    expect(experienceYears([], '2026-01-01')).toBeNull();
  });

  it('builds contract cards with roles grouped under their family', () => {
    const [card] = toCards(
      [
        {
          id: TERM,
          fullName: 'Dilnoza Rahimova',
          photoKey: 'photos/1.jpg',
          briefInfo: null,
          linkedinUrl: 'javascript:alert(1)',
          category: { id: TERM, name: 'Team leader' },
          updatedAt: new Date('2026-09-01T00:00:00Z'),
        },
      ],
      {
        roles: [
          {
            expertId: TERM,
            slug: 'water-engineer',
            nameEn: 'Water engineer',
            nameUz: 'Suv muhandisi',
            nameRu: 'Инженер водного хозяйства',
            familySlug: 'engineering',
            familyNameEn: 'Engineering',
            familyNameUz: 'Muhandislik',
            familyNameRu: 'Инженерия',
          },
        ],
        terms: [
          { expertId: TERM, id: TERM, name: 'Hydrologist', kind: 'job' },
          { expertId: TERM, id: TERM, name: 'GIS', kind: 'skill' },
        ],
        languages: [{ expertId: TERM, id: TERM, name: 'English', level: 'C1', proficiency: null }],
        periods: [engagement({ startDate: '2016-01-01', endDate: null })],
        degrees: [],
      },
      (key) => `https://files.example/${key}`,
      '2026-09-24',
    );
    const parsed = expertDirectoryCardSchema.parse(card);
    expect(parsed.roles[0]?.familySlug).toBe('engineering');
    expect(parsed.experienceYears).toBe(10);
    expect(parsed.photoUrl).toBe('https://files.example/photos/1.jpg');
    expect(parsed.jobs).toEqual([{ id: TERM, name: 'Hydrologist' }]);
    expect(parsed.skills).toEqual([{ id: TERM, name: 'GIS' }]);
    expect(parsed.languages[0]).toMatchObject({ level: 'C1', language: { name: 'English' } });
    expect(parsed.latestJob).toMatchObject({ ongoing: true, jobTitle: { name: 'Water engineer' } });
    expect(parsed.linkedinUrl).toBeNull();
  });

  it('shows the ongoing engagement first, then the latest ended one', () => {
    expect(
      latestJob([
        engagement({ startDate: '2010-01-01', endDate: '2014-01-01', jobName: 'Old' }),
        engagement({ startDate: '2018-01-01', endDate: '2022-01-01', jobName: 'Ended' }),
        engagement({ startDate: '2023-01-01', endDate: null, jobName: null, companyName: null }),
      ])?.jobTitle?.name,
    ).toBe('Ended');
    expect(latestJob([])).toBeNull();
  });

  it('keeps the highest degree held', () => {
    const row = { expertId: TERM, fieldOfStudy: null, institutionId: null, institutionName: null };
    expect(
      highestDegree([
        { ...row, degree: 'master' },
        { ...row, degree: 'phd', fieldOfStudy: 'Hydrology' },
        { ...row, degree: 'bachelor' },
      ]),
    ).toEqual({ degree: 'phd', fieldOfStudy: 'Hydrology', institution: null });
    expect(highestDegree([])).toBeNull();
  });
});

function engagement(overrides: Partial<EngagementRow>): EngagementRow {
  return {
    expertId: TERM,
    startDate: null,
    endDate: null,
    jobId: TERM,
    jobName: 'Water engineer',
    companyId: null,
    companyName: null,
    regionId: null,
    regionName: null,
    ...overrides,
  };
}

describe('tender expert positions', () => {
  const base = {
    title: 'Team Leader',
    roleSlug: 'team-leader',
    count: 1,
    isMandatory: true,
    minimumQualifications: '15 years of experience',
    personMonths: 12,
    assessment: 'scored' as const,
    ...EMPTY_POSITION_PROFILE,
    layer: 'L3' as const,
    evidenceQuote: 'Team Leader with 15 years of experience',
    sourceDocumentId: null,
  };

  it('shows verified positions once per title and counts the rest', () => {
    const visible = visiblePositions([
      { ...base, id: 'a', grounding: 'verified', runCreatedAt: new Date('2026-09-02T00:00:00Z') },
      { ...base, id: 'b', grounding: 'verified', runCreatedAt: new Date('2026-09-01T00:00:00Z') },
      { ...base, id: 'c', title: 'Hydrologist', grounding: 'not_found', runCreatedAt: new Date() },
      {
        ...base,
        id: 'd',
        title: 'Economist',
        roleSlug: 'Not A Slug',
        grounding: 'verified',
        runCreatedAt: new Date(),
      },
    ]);
    expect(visible.positions.map((position) => position.id)).toEqual(['d', 'a']);
    expect(visible.positions[0]?.roleSlug).toBeNull();
    expect(visible.notFound).toBe(1);
    expect(visible.superseded).toBe(1);
    expect(visible.positions[1]).toMatchObject({
      minimumQualifications: '15 years of experience',
      personMonths: 12,
      assessment: 'scored',
    });
  });
});
